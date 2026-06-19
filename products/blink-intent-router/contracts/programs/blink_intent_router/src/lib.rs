use anchor_lang::prelude::*;

declare_id!("CgMNmExLkZznKC4i2CULvyVG9KgJWPAScGBeoxqAnGac");

#[program]
pub mod blink_intent_router {
    use super::*;

    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        admin: Pubkey,
        fee_bps: u16,
        creator_fee_share_bps: u16,
    ) -> Result<()> {
        require!(fee_bps <= 500, RouterError::FeeTooHigh);
        require!(
            creator_fee_share_bps <= 10_000,
            RouterError::CreatorShareTooHigh
        );

        let config = &mut ctx.accounts.config;
        config.admin = admin;
        config.fee_bps = fee_bps;
        config.creator_fee_share_bps = creator_fee_share_bps;
        config.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn commit_route(
        ctx: Context<CommitRoute>,
        route_hash: [u8; 32],
        fee_bps: u16,
        expiry_ts: i64,
        amount_base_units: u64,
    ) -> Result<()> {
        require!(fee_bps <= 500, RouterError::FeeTooHigh);
        require!(amount_base_units > 0, RouterError::InvalidAmount);
        require!(
            expiry_ts > Clock::get()?.unix_timestamp,
            RouterError::QuoteExpired
        );

        let route = &mut ctx.accounts.route_commitment;
        route.user = ctx.accounts.user.key();
        route.creator = ctx.accounts.creator.key();
        route.route_hash = route_hash;
        route.fee_bps = fee_bps;
        route.expiry_ts = expiry_ts;
        route.amount_base_units = amount_base_units;
        route.created_ts = Clock::get()?.unix_timestamp;
        route.bump = ctx.bumps.route_commitment;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        payer = payer,
        space = 8 + RouterConfig::INIT_SPACE,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, RouterConfig>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(route_hash: [u8; 32])]
pub struct CommitRoute<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(
        init,
        payer = user,
        space = 8 + RouteCommitment::INIT_SPACE,
        seeds = [b"route", user.key().as_ref(), route_hash.as_ref()],
        bump
    )]
    pub route_commitment: Account<'info, RouteCommitment>,
    /// CHECK: creator is attribution metadata and an optional fee recipient in later settlement instructions.
    #[account(mut)]
    pub creator: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct RouterConfig {
    pub admin: Pubkey,
    pub fee_bps: u16,
    pub creator_fee_share_bps: u16,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct RouteCommitment {
    pub user: Pubkey,
    pub creator: Pubkey,
    pub route_hash: [u8; 32],
    pub fee_bps: u16,
    pub expiry_ts: i64,
    pub amount_base_units: u64,
    pub created_ts: i64,
    pub bump: u8,
}

#[error_code]
pub enum RouterError {
    #[msg("Fee is above the configured safety limit.")]
    FeeTooHigh,
    #[msg("Creator fee share must be at or below 100 percent.")]
    CreatorShareTooHigh,
    #[msg("Quote has expired.")]
    QuoteExpired,
    #[msg("Amount must be greater than zero.")]
    InvalidAmount,
}
