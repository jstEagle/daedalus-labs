use anchor_lang::prelude::*;

declare_id!("6m7yFVyMq1Wh7PzawMnn2cNivSdmL1yFuSX7kBjvRdoJ");

pub const JURISDICTION_NZ: u8 = 0;
pub const JURISDICTION_AU: u8 = 1;
pub const JURISDICTION_SG: u8 = 2;
pub const JURISDICTION_US_QP: u8 = 3;

#[program]
pub mod rwa_vault {
    use super::*;

    pub fn initialize_pool(ctx: Context<InitializePool>, terms: PoolTerms) -> Result<()> {
        require!(
            terms.max_investor_concentration_bps <= 10_000,
            VaultError::InvalidTerms
        );
        require!(terms.transfer_fee_bps <= 1_000, VaultError::InvalidTerms);
        require!(terms.pool_notional_cap_usd > 0, VaultError::InvalidTerms);

        let pool = &mut ctx.accounts.pool;
        pool.authority = ctx.accounts.authority.key();
        pool.terms = terms;
        Ok(())
    }

    pub fn upsert_credential(
        ctx: Context<UpsertCredential>,
        credential: CredentialInput,
    ) -> Result<()> {
        require!(
            credential.jurisdiction_code < 16,
            VaultError::InvalidJurisdiction
        );

        let account = &mut ctx.accounts.credential;
        account.pool = ctx.accounts.pool.key();
        account.investor = ctx.accounts.investor.key();
        account.approved = credential.approved;
        account.qualified_purchaser = credential.qualified_purchaser;
        account.jurisdiction_code = credential.jurisdiction_code;
        account.current_exposure_usd = credential.current_exposure_usd;
        Ok(())
    }

    pub fn execute_transfer_check(
        ctx: Context<ExecuteTransferCheck>,
        amount_usd: u64,
    ) -> Result<()> {
        require!(amount_usd > 0, VaultError::InvalidAmount);

        let pool = &ctx.accounts.pool;
        let credential = &mut ctx.accounts.credential;

        require!(credential.approved, VaultError::InvestorNotApproved);
        require!(
            credential.qualified_purchaser,
            VaultError::InvestorNotQualified
        );
        require!(
            jurisdiction_allowed(
                pool.terms.allowed_jurisdiction_mask,
                credential.jurisdiction_code
            ),
            VaultError::JurisdictionNotAllowed
        );

        let max_exposure = max_investor_exposure_usd(&pool.terms)?;
        let next_exposure = credential
            .current_exposure_usd
            .checked_add(amount_usd)
            .ok_or(VaultError::MathOverflow)?;

        require!(
            next_exposure <= max_exposure,
            VaultError::ConcentrationExceeded
        );
        credential.current_exposure_usd = next_exposure;
        Ok(())
    }

    pub fn initialize_waterfall(ctx: Context<InitializeWaterfall>) -> Result<()> {
        let waterfall = &mut ctx.accounts.waterfall;
        waterfall.pool = ctx.accounts.pool.key();
        waterfall.payments_received_usd = 0;
        waterfall.servicing_fee_paid_usd = 0;
        waterfall.senior_interest_paid_usd = 0;
        waterfall.senior_principal_paid_usd = 0;
        waterfall.reserve_top_up_paid_usd = 0;
        waterfall.junior_principal_paid_usd = 0;
        waterfall.issuer_residual_paid_usd = 0;
        Ok(())
    }

    pub fn record_repayment(
        ctx: Context<RecordRepayment>,
        amount_usd: u64,
        due: WaterfallDue,
    ) -> Result<AppliedWaterfall> {
        require!(amount_usd > 0, VaultError::InvalidAmount);

        let applied = apply_waterfall(amount_usd, &due)?;
        let waterfall = &mut ctx.accounts.waterfall;

        waterfall.payments_received_usd = checked_add(waterfall.payments_received_usd, amount_usd)?;
        waterfall.servicing_fee_paid_usd = checked_add(
            waterfall.servicing_fee_paid_usd,
            applied.servicing_fee_paid_usd,
        )?;
        waterfall.senior_interest_paid_usd = checked_add(
            waterfall.senior_interest_paid_usd,
            applied.senior_interest_paid_usd,
        )?;
        waterfall.senior_principal_paid_usd = checked_add(
            waterfall.senior_principal_paid_usd,
            applied.senior_principal_paid_usd,
        )?;
        waterfall.reserve_top_up_paid_usd = checked_add(
            waterfall.reserve_top_up_paid_usd,
            applied.reserve_top_up_paid_usd,
        )?;
        waterfall.junior_principal_paid_usd = checked_add(
            waterfall.junior_principal_paid_usd,
            applied.junior_principal_paid_usd,
        )?;
        waterfall.issuer_residual_paid_usd = checked_add(
            waterfall.issuer_residual_paid_usd,
            applied.issuer_residual_paid_usd,
        )?;

        Ok(applied)
    }
}

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(init, payer = authority, space = 8 + PoolConfig::INIT_SPACE)]
    pub pool: Account<'info, PoolConfig>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpsertCredential<'info> {
    #[account(has_one = authority)]
    pub pool: Account<'info, PoolConfig>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: Investor wallet is stored as an identity key and does not need account data.
    pub investor: UncheckedAccount<'info>,
    #[account(init, payer = authority, space = 8 + InvestorCredential::INIT_SPACE)]
    pub credential: Account<'info, InvestorCredential>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExecuteTransferCheck<'info> {
    pub pool: Account<'info, PoolConfig>,
    /// CHECK: Investor wallet is compared against the credential identity.
    pub investor: UncheckedAccount<'info>,
    #[account(
        mut,
        constraint = credential.pool == pool.key() @ VaultError::CredentialMismatch,
        constraint = credential.investor == investor.key() @ VaultError::CredentialMismatch
    )]
    pub credential: Account<'info, InvestorCredential>,
}

#[derive(Accounts)]
pub struct InitializeWaterfall<'info> {
    #[account(has_one = authority)]
    pub pool: Account<'info, PoolConfig>,
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + WaterfallState::INIT_SPACE)]
    pub waterfall: Account<'info, WaterfallState>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RecordRepayment<'info> {
    #[account(has_one = authority)]
    pub pool: Account<'info, PoolConfig>,
    pub authority: Signer<'info>,
    #[account(
        mut,
        constraint = waterfall.pool == pool.key() @ VaultError::WaterfallMismatch
    )]
    pub waterfall: Account<'info, WaterfallState>,
}

#[account]
#[derive(InitSpace)]
pub struct PoolConfig {
    pub authority: Pubkey,
    pub terms: PoolTerms,
}

#[account]
#[derive(InitSpace)]
pub struct InvestorCredential {
    pub pool: Pubkey,
    pub investor: Pubkey,
    pub approved: bool,
    pub qualified_purchaser: bool,
    pub jurisdiction_code: u8,
    pub current_exposure_usd: u64,
}

#[account]
#[derive(InitSpace)]
pub struct WaterfallState {
    pub pool: Pubkey,
    pub payments_received_usd: u64,
    pub servicing_fee_paid_usd: u64,
    pub senior_interest_paid_usd: u64,
    pub senior_principal_paid_usd: u64,
    pub reserve_top_up_paid_usd: u64,
    pub junior_principal_paid_usd: u64,
    pub issuer_residual_paid_usd: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct PoolTerms {
    pub pool_notional_cap_usd: u64,
    pub max_investor_concentration_bps: u16,
    pub transfer_fee_bps: u16,
    pub allowed_jurisdiction_mask: u16,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CredentialInput {
    pub approved: bool,
    pub qualified_purchaser: bool,
    pub jurisdiction_code: u8,
    pub current_exposure_usd: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct WaterfallDue {
    pub servicing_fee_usd: u64,
    pub senior_interest_due_usd: u64,
    pub senior_principal_due_usd: u64,
    pub reserve_top_up_usd: u64,
    pub junior_principal_due_usd: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct AppliedWaterfall {
    pub servicing_fee_paid_usd: u64,
    pub senior_interest_paid_usd: u64,
    pub senior_principal_paid_usd: u64,
    pub reserve_top_up_paid_usd: u64,
    pub junior_principal_paid_usd: u64,
    pub issuer_residual_paid_usd: u64,
    pub unpaid_usd: u64,
}

pub fn jurisdiction_allowed(mask: u16, jurisdiction_code: u8) -> bool {
    jurisdiction_code < 16 && (mask & (1u16 << jurisdiction_code)) != 0
}

pub fn max_investor_exposure_usd(terms: &PoolTerms) -> Result<u64> {
    terms
        .pool_notional_cap_usd
        .checked_mul(terms.max_investor_concentration_bps as u64)
        .and_then(|value| value.checked_div(10_000))
        .ok_or(VaultError::MathOverflow.into())
}

pub fn apply_waterfall(amount_usd: u64, due: &WaterfallDue) -> Result<AppliedWaterfall> {
    let mut remaining = amount_usd;
    let mut unpaid_usd = 0;

    let servicing_fee_paid_usd = pay_due(&mut remaining, &mut unpaid_usd, due.servicing_fee_usd)?;
    let senior_interest_paid_usd =
        pay_due(&mut remaining, &mut unpaid_usd, due.senior_interest_due_usd)?;
    let senior_principal_paid_usd = pay_due(
        &mut remaining,
        &mut unpaid_usd,
        due.senior_principal_due_usd,
    )?;
    let reserve_top_up_paid_usd = pay_due(&mut remaining, &mut unpaid_usd, due.reserve_top_up_usd)?;
    let junior_principal_paid_usd = pay_due(
        &mut remaining,
        &mut unpaid_usd,
        due.junior_principal_due_usd,
    )?;

    Ok(AppliedWaterfall {
        servicing_fee_paid_usd,
        senior_interest_paid_usd,
        senior_principal_paid_usd,
        reserve_top_up_paid_usd,
        junior_principal_paid_usd,
        issuer_residual_paid_usd: remaining,
        unpaid_usd,
    })
}

fn pay_due(remaining: &mut u64, unpaid_usd: &mut u64, requested_usd: u64) -> Result<u64> {
    let paid = (*remaining).min(requested_usd);
    *remaining = remaining
        .checked_sub(paid)
        .ok_or(VaultError::MathOverflow)?;
    *unpaid_usd = checked_add(
        *unpaid_usd,
        requested_usd
            .checked_sub(paid)
            .ok_or(VaultError::MathOverflow)?,
    )?;
    Ok(paid)
}

fn checked_add(left: u64, right: u64) -> Result<u64> {
    left.checked_add(right)
        .ok_or(VaultError::MathOverflow.into())
}

#[error_code]
pub enum VaultError {
    #[msg("Pool terms are invalid.")]
    InvalidTerms,
    #[msg("Jurisdiction code is invalid.")]
    InvalidJurisdiction,
    #[msg("Transfer amount must be positive.")]
    InvalidAmount,
    #[msg("Investor credential is not approved.")]
    InvestorNotApproved,
    #[msg("Investor credential is missing qualified purchaser status.")]
    InvestorNotQualified,
    #[msg("Investor jurisdiction is not allowed for this pool.")]
    JurisdictionNotAllowed,
    #[msg("Transfer would exceed investor concentration cap.")]
    ConcentrationExceeded,
    #[msg("Credential does not match pool and investor.")]
    CredentialMismatch,
    #[msg("Waterfall account does not match the selected pool.")]
    WaterfallMismatch,
    #[msg("Arithmetic overflow while evaluating vault policy.")]
    MathOverflow,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jurisdiction_mask_allows_configured_codes() {
        let mask = (1 << JURISDICTION_NZ) | (1 << JURISDICTION_AU) | (1 << JURISDICTION_SG);

        assert!(jurisdiction_allowed(mask, JURISDICTION_NZ));
        assert!(jurisdiction_allowed(mask, JURISDICTION_AU));
        assert!(jurisdiction_allowed(mask, JURISDICTION_SG));
        assert!(!jurisdiction_allowed(mask, JURISDICTION_US_QP));
        assert!(!jurisdiction_allowed(mask, 16));
    }

    #[test]
    fn concentration_limit_math_matches_policy() {
        let terms = PoolTerms {
            pool_notional_cap_usd: 10_000_000,
            max_investor_concentration_bps: 2_500,
            transfer_fee_bps: 20,
            allowed_jurisdiction_mask: 1 << JURISDICTION_NZ,
        };
        let max_exposure = max_investor_exposure_usd(&terms).expect("valid concentration math");

        assert_eq!(max_exposure, 2_500_000);
        assert!(2_400_000 + 50_000 <= max_exposure);
        assert!(2_400_000 + 150_000 > max_exposure);
    }

    #[test]
    fn concentration_limit_reports_overflow() {
        let terms = PoolTerms {
            pool_notional_cap_usd: u64::MAX,
            max_investor_concentration_bps: 10_000,
            transfer_fee_bps: 20,
            allowed_jurisdiction_mask: 1 << JURISDICTION_NZ,
        };

        assert!(max_investor_exposure_usd(&terms).is_err());
    }

    #[test]
    fn waterfall_pays_senior_obligations_before_junior_principal() {
        let due = WaterfallDue {
            servicing_fee_usd: 18_000,
            senior_interest_due_usd: 64_000,
            senior_principal_due_usd: 600_000,
            reserve_top_up_usd: 40_000,
            junior_principal_due_usd: 180_000,
        };

        let applied = apply_waterfall(980_000, &due).expect("waterfall applies");

        assert_eq!(applied.servicing_fee_paid_usd, 18_000);
        assert_eq!(applied.senior_interest_paid_usd, 64_000);
        assert_eq!(applied.senior_principal_paid_usd, 600_000);
        assert_eq!(applied.reserve_top_up_paid_usd, 40_000);
        assert_eq!(applied.junior_principal_paid_usd, 180_000);
        assert_eq!(applied.issuer_residual_paid_usd, 78_000);
        assert_eq!(applied.unpaid_usd, 0);
    }

    #[test]
    fn waterfall_tracks_shortfall_at_current_priority_level() {
        let due = WaterfallDue {
            servicing_fee_usd: 18_000,
            senior_interest_due_usd: 64_000,
            senior_principal_due_usd: 600_000,
            reserve_top_up_usd: 40_000,
            junior_principal_due_usd: 180_000,
        };

        let applied = apply_waterfall(100_000, &due).expect("waterfall applies");

        assert_eq!(applied.servicing_fee_paid_usd, 18_000);
        assert_eq!(applied.senior_interest_paid_usd, 64_000);
        assert_eq!(applied.senior_principal_paid_usd, 18_000);
        assert_eq!(applied.reserve_top_up_paid_usd, 0);
        assert_eq!(applied.junior_principal_paid_usd, 0);
        assert_eq!(applied.issuer_residual_paid_usd, 0);
        assert_eq!(applied.unpaid_usd, 802_000);
    }
}
