use anchor_lang::prelude::*;

declare_id!("87oRxQg25fMzRWxB8dYL5oJ6Uf63REqHojVovVdCkXDn");

#[program]
pub mod risk_oracle_quorum {
    use super::*;

    pub fn initialize_feed(
        ctx: Context<InitializeFeed>,
        feed_id: [u8; 32],
        required_votes: u8,
        stale_after_seconds: i64,
        warn_threshold_bps: u32,
        critical_threshold_bps: u32,
        operator_authorities: Vec<Pubkey>,
    ) -> Result<()> {
        validate_feed_settings(
            required_votes,
            stale_after_seconds,
            warn_threshold_bps,
            critical_threshold_bps,
            &operator_authorities,
        )?;

        let feed = &mut ctx.accounts.feed;
        feed.authority = ctx.accounts.authority.key();
        feed.feed_id = feed_id;
        feed.required_votes = required_votes;
        feed.stale_after_seconds = stale_after_seconds;
        feed.warn_threshold_bps = warn_threshold_bps;
        feed.critical_threshold_bps = critical_threshold_bps;
        feed.operator_authorities = operator_authorities;
        feed.bump = ctx.bumps.feed;
        Ok(())
    }

    pub fn initialize_report(ctx: Context<InitializeReport>) -> Result<()> {
        let report = &mut ctx.accounts.report;
        report.feed = ctx.accounts.feed.key();
        report.value_bps = 0;
        report.updated_at = 0;
        report.quorum_met = false;
        report.severity = Severity::Nominal;
        report.votes = Vec::new();
        report.bump = ctx.bumps.report;
        Ok(())
    }

    pub fn submit_report(
        ctx: Context<SubmitReport>,
        value_bps: u32,
        observed_slot: u64,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        let clock = Clock::get()?;
        let report = &mut ctx.accounts.report;

        require_keys_eq!(
            report.feed,
            ctx.accounts.feed.key(),
            RiskOracleError::FeedMismatch
        );
        require!(
            is_authorized_operator(&ctx.accounts.feed, &ctx.accounts.operator.key()),
            RiskOracleError::UnauthorizedOperator
        );
        validate_vote_inputs(observed_slot, &evidence_hash)?;

        let vote = OperatorVote {
            operator: ctx.accounts.operator.key(),
            value_bps,
            observed_slot,
            observed_at: clock.unix_timestamp,
            evidence_hash,
        };

        upsert_vote(&mut report.votes, vote)?;
        report.value_bps = average_value(&report.votes);
        report.updated_at = clock.unix_timestamp;
        report.quorum_met = report.votes.len() >= ctx.accounts.feed.required_votes as usize;
        report.severity = Severity::from_value(
            report.value_bps,
            ctx.accounts.feed.warn_threshold_bps,
            ctx.accounts.feed.critical_threshold_bps,
        );
        Ok(())
    }

    pub fn assert_policy_read(ctx: Context<AssertPolicyRead>) -> Result<()> {
        let clock = Clock::get()?;
        let feed = &ctx.accounts.feed;
        let report = &ctx.accounts.report;
        require!(report.quorum_met, RiskOracleError::QuorumNotMet);
        require!(
            clock.unix_timestamp - report.updated_at <= feed.stale_after_seconds,
            RiskOracleError::ReportStale
        );
        require!(
            report.severity != Severity::Breach,
            RiskOracleError::RiskThresholdBreached
        );
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(feed_id: [u8; 32])]
pub struct InitializeFeed<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + RiskFeed::INIT_SPACE,
        seeds = [b"feed", feed_id.as_ref()],
        bump
    )]
    pub feed: Account<'info, RiskFeed>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitializeReport<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub feed: Account<'info, RiskFeed>,
    #[account(
        init,
        payer = payer,
        space = 8 + ConsensusReport::INIT_SPACE,
        seeds = [b"report", feed.key().as_ref()],
        bump
    )]
    pub report: Account<'info, ConsensusReport>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitReport<'info> {
    pub operator: Signer<'info>,
    pub feed: Account<'info, RiskFeed>,
    #[account(mut, seeds = [b"report", feed.key().as_ref()], bump = report.bump)]
    pub report: Account<'info, ConsensusReport>,
}

#[derive(Accounts)]
pub struct AssertPolicyRead<'info> {
    pub feed: Account<'info, RiskFeed>,
    #[account(seeds = [b"report", feed.key().as_ref()], bump = report.bump)]
    pub report: Account<'info, ConsensusReport>,
}

#[account]
#[derive(InitSpace)]
pub struct RiskFeed {
    pub authority: Pubkey,
    pub feed_id: [u8; 32],
    pub required_votes: u8,
    pub stale_after_seconds: i64,
    pub warn_threshold_bps: u32,
    pub critical_threshold_bps: u32,
    #[max_len(16)]
    pub operator_authorities: Vec<Pubkey>,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct ConsensusReport {
    pub feed: Pubkey,
    pub value_bps: u32,
    pub updated_at: i64,
    pub quorum_met: bool,
    pub severity: Severity,
    #[max_len(16)]
    pub votes: Vec<OperatorVote>,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct OperatorVote {
    pub operator: Pubkey,
    pub value_bps: u32,
    pub observed_slot: u64,
    pub observed_at: i64,
    pub evidence_hash: [u8; 32],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq, Eq)]
pub enum Severity {
    Nominal,
    Watch,
    Breach,
}

impl Severity {
    fn from_value(value_bps: u32, warn_threshold_bps: u32, critical_threshold_bps: u32) -> Self {
        if value_bps >= critical_threshold_bps {
            Self::Breach
        } else if value_bps >= warn_threshold_bps {
            Self::Watch
        } else {
            Self::Nominal
        }
    }
}

fn upsert_vote(votes: &mut Vec<OperatorVote>, vote: OperatorVote) -> Result<()> {
    if let Some(existing) = votes.iter_mut().find(|item| item.operator == vote.operator) {
        *existing = vote;
        return Ok(());
    }

    require!(votes.len() < 16, RiskOracleError::TooManyVotes);
    votes.push(vote);
    Ok(())
}

fn validate_feed_settings(
    required_votes: u8,
    stale_after_seconds: i64,
    warn_threshold_bps: u32,
    critical_threshold_bps: u32,
    operator_authorities: &[Pubkey],
) -> Result<()> {
    require!(required_votes > 0, RiskOracleError::InvalidQuorum);
    require!(
        stale_after_seconds > 0,
        RiskOracleError::InvalidStaleThreshold
    );
    require!(
        warn_threshold_bps <= critical_threshold_bps,
        RiskOracleError::InvalidThresholds
    );
    require!(
        !operator_authorities.is_empty(),
        RiskOracleError::NoOperatorsConfigured
    );
    require!(
        operator_authorities.len() <= 16,
        RiskOracleError::TooManyOperatorsConfigured
    );
    require!(
        required_votes as usize <= operator_authorities.len(),
        RiskOracleError::InvalidQuorum
    );

    for (index, operator) in operator_authorities.iter().enumerate() {
        require!(
            !operator_authorities[index + 1..].contains(operator),
            RiskOracleError::DuplicateOperator
        );
    }

    Ok(())
}

fn is_authorized_operator(feed: &RiskFeed, operator: &Pubkey) -> bool {
    feed.operator_authorities.contains(operator)
}

fn validate_vote_inputs(observed_slot: u64, evidence_hash: &[u8; 32]) -> Result<()> {
    require!(observed_slot > 0, RiskOracleError::InvalidObservedSlot);
    require!(
        evidence_hash.iter().any(|byte| *byte != 0),
        RiskOracleError::InvalidEvidenceHash
    );
    Ok(())
}

fn average_value(votes: &[OperatorVote]) -> u32 {
    if votes.is_empty() {
        return 0;
    }

    let total: u64 = votes.iter().map(|vote| vote.value_bps as u64).sum();
    (total / votes.len() as u64) as u32
}

#[error_code]
pub enum RiskOracleError {
    #[msg("Quorum must require at least one vote.")]
    InvalidQuorum,
    #[msg("Feed stale threshold must be positive.")]
    InvalidStaleThreshold,
    #[msg("Warn threshold must be less than or equal to critical threshold.")]
    InvalidThresholds,
    #[msg("At least one operator authority must be configured.")]
    NoOperatorsConfigured,
    #[msg("A feed can configure at most sixteen operator authorities.")]
    TooManyOperatorsConfigured,
    #[msg("Operator authority list contains a duplicate key.")]
    DuplicateOperator,
    #[msg("Signer is not authorized to submit reports for this feed.")]
    UnauthorizedOperator,
    #[msg("Observed slot must be greater than zero.")]
    InvalidObservedSlot,
    #[msg("Evidence hash must not be empty.")]
    InvalidEvidenceHash,
    #[msg("Consensus report belongs to another feed.")]
    FeedMismatch,
    #[msg("Consensus report has reached its operator vote capacity.")]
    TooManyVotes,
    #[msg("Feed quorum not met. Policy action is paused.")]
    QuorumNotMet,
    #[msg("Report stale. Policy action is paused.")]
    ReportStale,
    #[msg("Risk threshold breached. Policy action is paused.")]
    RiskThresholdBreached,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_launch_feed_settings() {
        let operators = vec![
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];

        assert!(validate_feed_settings(2, 300, 300, 600, &operators).is_ok());
        assert!(validate_feed_settings(0, 300, 300, 600, &operators).is_err());
        assert!(validate_feed_settings(4, 300, 300, 600, &operators).is_err());
        assert!(validate_feed_settings(2, 0, 300, 600, &operators).is_err());
        assert!(validate_feed_settings(2, 300, 700, 600, &operators).is_err());
        assert!(validate_feed_settings(1, 300, 300, 600, &[]).is_err());
    }

    #[test]
    fn rejects_duplicate_operator_authorities() {
        let operator = Pubkey::new_unique();
        let operators = vec![operator, operator];

        assert!(validate_feed_settings(1, 300, 300, 600, &operators).is_err());
    }

    #[test]
    fn checks_authorized_operator_membership() {
        let operator = Pubkey::new_unique();
        let feed = RiskFeed {
            authority: Pubkey::new_unique(),
            feed_id: [0; 32],
            required_votes: 1,
            stale_after_seconds: 300,
            warn_threshold_bps: 300,
            critical_threshold_bps: 600,
            operator_authorities: vec![operator],
            bump: 255,
        };

        assert!(is_authorized_operator(&feed, &operator));
        assert!(!is_authorized_operator(&feed, &Pubkey::new_unique()));
    }

    #[test]
    fn validates_vote_inputs() {
        assert!(validate_vote_inputs(42, &[1; 32]).is_ok());
        assert!(validate_vote_inputs(0, &[1; 32]).is_err());
        assert!(validate_vote_inputs(42, &[0; 32]).is_err());
    }

    #[test]
    fn upserts_operator_vote_and_recomputes_average() {
        let operator = Pubkey::new_unique();
        let other_operator = Pubkey::new_unique();
        let mut votes = vec![OperatorVote {
            operator,
            value_bps: 300,
            observed_slot: 42,
            observed_at: 1_820_000_000,
            evidence_hash: [1; 32],
        }];

        upsert_vote(
            &mut votes,
            OperatorVote {
                operator,
                value_bps: 450,
                observed_slot: 43,
                observed_at: 1_820_000_001,
                evidence_hash: [2; 32],
            },
        )
        .unwrap();
        upsert_vote(
            &mut votes,
            OperatorVote {
                operator: other_operator,
                value_bps: 150,
                observed_slot: 44,
                observed_at: 1_820_000_002,
                evidence_hash: [3; 32],
            },
        )
        .unwrap();

        assert_eq!(votes.len(), 2);
        assert_eq!(votes[0].value_bps, 450);
        assert_eq!(average_value(&votes), 300);
    }

    #[test]
    fn rejects_vote_capacity_overflow() {
        let mut votes = (0..16)
            .map(|index| OperatorVote {
                operator: Pubkey::new_unique(),
                value_bps: 100 + index,
                observed_slot: 42 + index as u64,
                observed_at: 1_820_000_000 + index as i64,
                evidence_hash: [1; 32],
            })
            .collect::<Vec<_>>();

        assert!(upsert_vote(
            &mut votes,
            OperatorVote {
                operator: Pubkey::new_unique(),
                value_bps: 900,
                observed_slot: 99,
                observed_at: 1_820_000_099,
                evidence_hash: [2; 32],
            },
        )
        .is_err());
    }
}
