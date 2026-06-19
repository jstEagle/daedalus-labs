use anchor_lang::prelude::*;

declare_id!("9zcL9sReX6LdN3k1i6WbuJ78q1Z97WMQEsyQLaFXs6HF");

const BPS_DENOMINATOR: u64 = 10_000;

#[program]
pub mod volta_amm {
    use super::*;

    pub fn initialize_market(
        ctx: Context<InitializeMarket>,
        symbol: [u8; 16],
        oracle_confidence_limit_bps: u16,
        stale_after_slots: u64,
        quote_valid_slots: u64,
    ) -> Result<()> {
        require!(oracle_confidence_limit_bps > 0, VoltaError::InvalidConfig);
        require!(stale_after_slots > 0, VoltaError::InvalidConfig);
        require!(quote_valid_slots > 0, VoltaError::InvalidConfig);

        let market = &mut ctx.accounts.market;
        market.authority = ctx.accounts.authority.key();
        market.symbol = symbol;
        market.oracle_confidence_limit_bps = oracle_confidence_limit_bps;
        market.stale_after_slots = stale_after_slots;
        market.quote_valid_slots = quote_valid_slots;
        market.bump = ctx.bumps.market;
        Ok(())
    }

    pub fn deposit_collateral(ctx: Context<MutateVault>, amount: u64) -> Result<()> {
        require!(amount > 0, VoltaError::InvalidAmount);
        let vault = &mut ctx.accounts.vault;
        vault.authority = ctx.accounts.authority.key();
        vault.market = ctx.accounts.market.key();
        vault.total_collateral = vault
            .total_collateral
            .checked_add(amount)
            .ok_or(VoltaError::MathOverflow)?;
        Ok(())
    }

    pub fn top_up_collateral(ctx: Context<TopUpVault>, amount: u64) -> Result<()> {
        require!(amount > 0, VoltaError::InvalidAmount);
        let vault = &mut ctx.accounts.vault;
        vault.total_collateral = vault
            .total_collateral
            .checked_add(amount)
            .ok_or(VoltaError::MathOverflow)?;
        Ok(())
    }

    pub fn reserve_quote(
        ctx: Context<ReserveQuote>,
        side: OptionSide,
        strike_price: u64,
        quantity: u64,
        premium: u64,
        taker_limit_premium: u64,
        max_slippage_bps: u16,
        oracle_price: u64,
        oracle_confidence_bps: u16,
        oracle_slot: u64,
        expiry_slot: u64,
    ) -> Result<()> {
        require!(strike_price > 0, VoltaError::InvalidAmount);
        require!(quantity > 0, VoltaError::InvalidAmount);
        require!(premium > 0, VoltaError::InvalidAmount);
        require!(taker_limit_premium >= premium, VoltaError::SlippageExceeded);
        validate_slippage(premium, taker_limit_premium, max_slippage_bps)?;

        let market = &ctx.accounts.market;
        let current_slot = Clock::get()?.slot;
        require!(expiry_slot > current_slot, VoltaError::InvalidExpiry);
        validate_oracle(market, oracle_confidence_bps, oracle_slot, current_slot)?;
        let valid_until_slot = oracle_slot
            .checked_add(market.quote_valid_slots)
            .ok_or(VoltaError::MathOverflow)?;
        validate_quote_window(valid_until_slot, current_slot)?;

        let vault = &mut ctx.accounts.vault;
        let required = collateral_required(side, strike_price, quantity)?;
        let available = vault
            .total_collateral
            .checked_sub(vault.reserved_collateral)
            .ok_or(VoltaError::MathOverflow)?;
        require!(available >= required, VoltaError::InsufficientCollateral);

        let position = &mut ctx.accounts.position;
        position.owner = ctx.accounts.trader.key();
        position.market = market.key();
        position.side = side;
        position.strike_price = strike_price;
        position.quantity = quantity;
        position.premium_paid = premium;
        position.oracle_price_at_open = oracle_price;
        position.open_slot = current_slot;
        position.valid_until_slot = valid_until_slot;
        position.expiry_slot = expiry_slot;
        position.settled = false;

        vault.reserved_collateral = vault
            .reserved_collateral
            .checked_add(required)
            .ok_or(VoltaError::MathOverflow)?;
        vault.open_interest = vault
            .open_interest
            .checked_add(quantity)
            .ok_or(VoltaError::MathOverflow)?;
        Ok(())
    }

    pub fn settle_position(ctx: Context<SettlePosition>, expiry_price: u64) -> Result<()> {
        let position = &mut ctx.accounts.position;
        require!(!position.settled, VoltaError::AlreadySettled);
        require!(
            Clock::get()?.slot >= position.expiry_slot,
            VoltaError::OptionNotExpired
        );

        let vault = &mut ctx.accounts.vault;
        let payout = settlement_value(
            position.side,
            position.strike_price,
            expiry_price,
            position.quantity,
        )?;
        let required =
            collateral_required(position.side, position.strike_price, position.quantity)?;

        vault.reserved_collateral = vault
            .reserved_collateral
            .checked_sub(required)
            .ok_or(VoltaError::MathOverflow)?;
        vault.total_collateral = vault
            .total_collateral
            .checked_sub(payout)
            .ok_or(VoltaError::InsufficientCollateral)?;
        vault.open_interest = vault
            .open_interest
            .checked_sub(position.quantity)
            .ok_or(VoltaError::MathOverflow)?;
        position.settled = true;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(symbol: [u8; 16])]
pub struct InitializeMarket<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", symbol.as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MutateVault<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = authority,
        space = 8 + Vault::INIT_SPACE,
        seeds = [b"vault", market.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ReserveQuote<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump, has_one = market)]
    pub vault: Account<'info, Vault>,
    #[account(init, payer = trader, space = 8 + Position::INIT_SPACE)]
    pub position: Account<'info, Position>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SettlePosition<'info> {
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump, has_one = market)]
    pub vault: Account<'info, Vault>,
    #[account(mut, has_one = market)]
    pub position: Account<'info, Position>,
}

#[derive(Accounts)]
pub struct TopUpVault<'info> {
    pub authority: Signer<'info>,
    pub market: Account<'info, Market>,
    #[account(mut, seeds = [b"vault", market.key().as_ref()], bump, has_one = market, has_one = authority)]
    pub vault: Account<'info, Vault>,
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub authority: Pubkey,
    pub symbol: [u8; 16],
    pub oracle_confidence_limit_bps: u16,
    pub stale_after_slots: u64,
    pub quote_valid_slots: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Default)]
pub struct Vault {
    pub authority: Pubkey,
    pub market: Pubkey,
    pub total_collateral: u64,
    pub reserved_collateral: u64,
    pub open_interest: u64,
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub side: OptionSide,
    pub strike_price: u64,
    pub quantity: u64,
    pub premium_paid: u64,
    pub oracle_price_at_open: u64,
    pub open_slot: u64,
    pub valid_until_slot: u64,
    pub expiry_slot: u64,
    pub settled: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum OptionSide {
    Call,
    Put,
}

fn validate_oracle(
    market: &Market,
    confidence_bps: u16,
    oracle_slot: u64,
    current_slot: u64,
) -> Result<()> {
    require!(
        confidence_bps <= market.oracle_confidence_limit_bps,
        VoltaError::OracleConfidenceExceeded
    );
    let age = current_slot
        .checked_sub(oracle_slot)
        .ok_or(VoltaError::StaleOracle)?;
    require!(age <= market.stale_after_slots, VoltaError::StaleOracle);
    Ok(())
}

fn validate_quote_window(valid_until_slot: u64, current_slot: u64) -> Result<()> {
    require!(current_slot <= valid_until_slot, VoltaError::QuoteExpired);
    Ok(())
}

fn validate_slippage(premium: u64, taker_limit_premium: u64, max_slippage_bps: u16) -> Result<()> {
    require!(
        u64::from(max_slippage_bps) <= 500,
        VoltaError::InvalidSlippage
    );
    let max_allowed = premium
        .checked_mul(BPS_DENOMINATOR + u64::from(max_slippage_bps))
        .and_then(|value| value.checked_div(BPS_DENOMINATOR))
        .ok_or(VoltaError::MathOverflow)?;
    require!(
        taker_limit_premium <= max_allowed,
        VoltaError::SlippageExceeded
    );
    Ok(())
}

fn collateral_required(side: OptionSide, strike_price: u64, quantity: u64) -> Result<u64> {
    let notional = strike_price
        .checked_mul(quantity)
        .ok_or(VoltaError::MathOverflow)?;
    match side {
        OptionSide::Call | OptionSide::Put => notional
            .checked_div(BPS_DENOMINATOR)
            .ok_or(VoltaError::MathOverflow.into()),
    }
}

fn settlement_value(
    side: OptionSide,
    strike_price: u64,
    expiry_price: u64,
    quantity: u64,
) -> Result<u64> {
    let intrinsic = match side {
        OptionSide::Call => expiry_price.saturating_sub(strike_price),
        OptionSide::Put => strike_price.saturating_sub(expiry_price),
    };
    intrinsic
        .checked_mul(quantity)
        .and_then(|value| value.checked_div(BPS_DENOMINATOR))
        .ok_or(VoltaError::MathOverflow.into())
}

#[error_code]
pub enum VoltaError {
    #[msg("Invalid market configuration")]
    InvalidConfig,
    #[msg("Invalid amount")]
    InvalidAmount,
    #[msg("Oracle confidence exceeded limit")]
    OracleConfidenceExceeded,
    #[msg("Oracle update is stale")]
    StaleOracle,
    #[msg("Quote valid-until slot has passed")]
    QuoteExpired,
    #[msg("Insufficient collateral")]
    InsufficientCollateral,
    #[msg("Position already settled")]
    AlreadySettled,
    #[msg("Option has not reached expiry")]
    OptionNotExpired,
    #[msg("Invalid expiry")]
    InvalidExpiry,
    #[msg("Invalid slippage")]
    InvalidSlippage,
    #[msg("Taker limit exceeds allowed slippage")]
    SlippageExceeded,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn market() -> Market {
        Market {
            authority: Pubkey::default(),
            symbol: *b"SOL-USD\0\0\0\0\0\0\0\0\0",
            oracle_confidence_limit_bps: 60,
            stale_after_slots: 24,
            quote_valid_slots: 8,
            bump: 1,
        }
    }

    #[test]
    fn rejects_stale_oracle() {
        let result = validate_oracle(&market(), 30, 100, 130);
        assert!(matches!(result, Err(error) if error == VoltaError::StaleOracle.into()));
    }

    #[test]
    fn rejects_wide_oracle_confidence() {
        let result = validate_oracle(&market(), 75, 100, 105);
        assert!(
            matches!(result, Err(error) if error == VoltaError::OracleConfidenceExceeded.into())
        );
    }

    #[test]
    fn quote_validity_can_be_shorter_than_oracle_staleness() {
        let quote_valid_until = 100_u64.checked_add(market().quote_valid_slots).unwrap();
        assert_eq!(quote_valid_until, 108);
        assert!(109 <= 100 + market().stale_after_slots);
        assert!(matches!(
            validate_quote_window(quote_valid_until, 109),
            Err(error) if error == VoltaError::QuoteExpired.into()
        ));
    }

    #[test]
    fn computes_call_settlement() {
        let payout = settlement_value(OptionSide::Call, 1_500_000, 1_625_000, 20_000).unwrap();
        assert_eq!(payout, 250_000);
    }

    #[test]
    fn computes_put_settlement() {
        let payout = settlement_value(OptionSide::Put, 1_500_000, 1_430_000, 10_000).unwrap();
        assert_eq!(payout, 70_000);
    }

    #[test]
    fn computes_reserved_collateral() {
        let required = collateral_required(OptionSide::Put, 1_500_000, 20_000).unwrap();
        assert_eq!(required, 3_000_000);
    }

    #[test]
    fn accepts_bounded_taker_slippage() {
        assert!(validate_slippage(125_000, 125_937, 75).is_ok());
    }

    #[test]
    fn rejects_limit_above_taker_slippage() {
        assert!(matches!(
            validate_slippage(125_000, 130_000, 75),
            Err(error) if error == VoltaError::SlippageExceeded.into()
        ));
    }

    #[test]
    fn rejects_unbounded_slippage() {
        assert!(matches!(
            validate_slippage(125_000, 140_000, 650),
            Err(error) if error == VoltaError::InvalidSlippage.into()
        ));
    }
}
