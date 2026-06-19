use anchor_lang::prelude::*;

declare_id!("FquzzQ4acbjdD7VyHuwibho9sGDwcWPwgFvT5zxZafJa");

#[program]
pub mod micro_vaults {
    use super::*;

    pub fn initialize_pool(ctx: Context<InitializePool>, fee_bps: u16) -> Result<()> {
        require!(fee_bps <= 1_000, VaultError::FeeTooHigh);

        let pool = &mut ctx.accounts.pool;
        pool.authority = ctx.accounts.authority.key();
        pool.total_deposited_lamports = 0;
        pool.pending_batch_lamports = 0;
        pool.fee_bps = fee_bps;
        pool.bump = ctx.bumps.pool;
        Ok(())
    }

    pub fn create_goal(
        ctx: Context<CreateGoal>,
        title: String,
        target_lamports: u64,
        receipt_hash: [u8; 32],
    ) -> Result<()> {
        require!(!title.trim().is_empty(), VaultError::InvalidTitle);
        require!(
            title.as_bytes().len() <= Goal::MAX_TITLE_BYTES,
            VaultError::TitleTooLong
        );
        require!(target_lamports > 0, VaultError::InvalidAmount);

        let goal = &mut ctx.accounts.goal;
        goal.owner = ctx.accounts.owner.key();
        goal.pool = ctx.accounts.pool.key();
        goal.title = title;
        goal.target_lamports = target_lamports;
        goal.deposited_lamports = 0;
        goal.pending_deposit_lamports = 0;
        goal.status = GoalStatus::Active;
        goal.receipt_hash = receipt_hash;
        goal.bump = ctx.bumps.goal;
        Ok(())
    }

    pub fn queue_deposit(ctx: Context<MutateGoal>, lamports: u64) -> Result<()> {
        require!(lamports > 0, VaultError::InvalidAmount);

        let pool = &mut ctx.accounts.pool;
        let goal = &mut ctx.accounts.goal;
        require!(
            goal.status == GoalStatus::Active,
            VaultError::PendingSettlement
        );

        goal.pending_deposit_lamports = goal
            .pending_deposit_lamports
            .checked_add(lamports)
            .ok_or(VaultError::MathOverflow)?;
        goal.status = GoalStatus::Settling;
        pool.pending_batch_lamports = pool
            .pending_batch_lamports
            .checked_add(lamports)
            .ok_or(VaultError::MathOverflow)?;
        Ok(())
    }

    pub fn settle_batch(ctx: Context<SettleBatch>) -> Result<()> {
        let pool = &mut ctx.accounts.pool;
        let goal = &mut ctx.accounts.goal;
        require!(
            goal.status == GoalStatus::Settling,
            VaultError::NoPendingSettlement
        );
        require!(
            goal.pending_deposit_lamports > 0,
            VaultError::NoPendingSettlement
        );

        pool.total_deposited_lamports = pool
            .total_deposited_lamports
            .checked_add(goal.pending_deposit_lamports)
            .ok_or(VaultError::MathOverflow)?;
        pool.pending_batch_lamports = pool
            .pending_batch_lamports
            .checked_sub(goal.pending_deposit_lamports)
            .ok_or(VaultError::MathOverflow)?;
        goal.deposited_lamports = goal
            .deposited_lamports
            .checked_add(goal.pending_deposit_lamports)
            .ok_or(VaultError::MathOverflow)?;
        goal.pending_deposit_lamports = 0;
        goal.status = GoalStatus::Active;
        Ok(())
    }

    pub fn withdraw(ctx: Context<MutateGoal>, lamports: u64) -> Result<()> {
        require!(lamports > 0, VaultError::InvalidAmount);

        let pool = &mut ctx.accounts.pool;
        let goal = &mut ctx.accounts.goal;
        require!(
            goal.status == GoalStatus::Active,
            VaultError::PendingSettlement
        );
        require!(
            goal.deposited_lamports >= lamports,
            VaultError::InsufficientGoalBalance
        );
        require!(
            pool.total_deposited_lamports >= lamports,
            VaultError::InsufficientPoolBalance
        );

        goal.deposited_lamports = goal
            .deposited_lamports
            .checked_sub(lamports)
            .ok_or(VaultError::MathOverflow)?;
        pool.total_deposited_lamports = pool
            .total_deposited_lamports
            .checked_sub(lamports)
            .ok_or(VaultError::MathOverflow)?;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + VaultPool::SPACE,
        seeds = [b"pool", authority.key().as_ref()],
        bump
    )]
    pub pool: Account<'info, VaultPool>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(title: String, target_lamports: u64, receipt_hash: [u8; 32])]
pub struct CreateGoal<'info> {
    #[account(mut)]
    pub pool: Account<'info, VaultPool>,
    #[account(
        init,
        payer = owner,
        space = 8 + Goal::SPACE,
        seeds = [b"goal", pool.key().as_ref(), owner.key().as_ref(), receipt_hash.as_ref()],
        bump
    )]
    pub goal: Account<'info, Goal>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MutateGoal<'info> {
    #[account(mut)]
    pub pool: Account<'info, VaultPool>,
    #[account(
        mut,
        has_one = pool,
        has_one = owner
    )]
    pub goal: Account<'info, Goal>,
    pub owner: Signer<'info>,
}

#[derive(Accounts)]
pub struct SettleBatch<'info> {
    #[account(mut, has_one = authority)]
    pub pool: Account<'info, VaultPool>,
    #[account(mut, has_one = pool)]
    pub goal: Account<'info, Goal>,
    pub authority: Signer<'info>,
}

#[account]
pub struct VaultPool {
    pub authority: Pubkey,
    pub total_deposited_lamports: u64,
    pub pending_batch_lamports: u64,
    pub fee_bps: u16,
    pub bump: u8,
}

impl VaultPool {
    pub const SPACE: usize = 32 + 8 + 8 + 2 + 1;
}

#[account]
pub struct Goal {
    pub owner: Pubkey,
    pub pool: Pubkey,
    pub title: String,
    pub target_lamports: u64,
    pub deposited_lamports: u64,
    pub pending_deposit_lamports: u64,
    pub status: GoalStatus,
    pub receipt_hash: [u8; 32],
    pub bump: u8,
}

impl Goal {
    pub const MAX_TITLE_BYTES: usize = 48;
    pub const SPACE: usize = 32 + 32 + 4 + Self::MAX_TITLE_BYTES + 8 + 8 + 8 + 1 + 32 + 1;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum GoalStatus {
    Active,
    Settling,
    Closed,
}

#[error_code]
pub enum VaultError {
    #[msg("Fee is above the protocol cap.")]
    FeeTooHigh,
    #[msg("Goal title is required.")]
    InvalidTitle,
    #[msg("Goal title is too long.")]
    TitleTooLong,
    #[msg("Amount must be positive.")]
    InvalidAmount,
    #[msg("This goal has pending settlement. Try again after the batch closes.")]
    PendingSettlement,
    #[msg("This goal has no pending settlement to close.")]
    NoPendingSettlement,
    #[msg("Goal balance is too low.")]
    InsufficientGoalBalance,
    #[msg("Pool balance is too low.")]
    InsufficientPoolBalance,
    #[msg("Arithmetic overflow.")]
    MathOverflow,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn account_sizes_cover_fixed_fields() {
        assert!(VaultPool::SPACE >= 51);
        assert!(Goal::SPACE >= 174);
    }

    #[test]
    fn goal_status_round_trips() {
        let status = GoalStatus::Settling;
        let mut encoded = Vec::new();
        status.serialize(&mut encoded).unwrap();
        let decoded = GoalStatus::try_from_slice(&encoded).unwrap();
        assert!(decoded == status);
    }
}
