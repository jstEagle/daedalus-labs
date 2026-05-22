use crate::market::{Instrument, Price, Quantity, Side, Timestamp};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash, Serialize, Deserialize)]
pub struct OrderId(pub u64);

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrderType {
    Market,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Order {
    pub id: OrderId,
    pub created_at: Timestamp,
    pub instrument: Instrument,
    pub side: Side,
    pub quantity: Quantity,
    pub order_type: OrderType,
}

impl Order {
    #[must_use]
    pub fn market(
        id: OrderId,
        created_at: Timestamp,
        instrument: Instrument,
        side: Side,
        quantity: Quantity,
    ) -> Self {
        Self {
            id,
            created_at,
            instrument,
            side,
            quantity,
            order_type: OrderType::Market,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AmbiguousCandlePolicy {
    CloseOnly,
    Conservative,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct ExecutionConfig {
    pub taker_fee_bps: f64,
    pub slippage_bps: f64,
    pub spread_bps: f64,
    pub order_delay_events: usize,
    pub ambiguous_candle_policy: AmbiguousCandlePolicy,
}

impl Default for ExecutionConfig {
    fn default() -> Self {
        Self {
            taker_fee_bps: 10.0,
            slippage_bps: 0.0,
            spread_bps: 0.0,
            order_delay_events: 0,
            ambiguous_candle_policy: AmbiguousCandlePolicy::CloseOnly,
        }
    }
}

impl ExecutionConfig {
    #[must_use]
    pub fn fill_price(self, reference_price: Price, side: Side) -> Price {
        let bps = (self.slippage_bps + self.spread_bps / 2.0) / 10_000.0;
        let multiplier = match side {
            Side::Buy => 1.0 + bps,
            Side::Sell => 1.0 - bps,
        };
        Price(reference_price.0 * multiplier)
    }

    #[must_use]
    pub fn fee(self, price: Price, quantity: Quantity) -> f64 {
        price.0 * quantity.0 * self.taker_fee_bps / 10_000.0
    }
}

#[cfg(test)]
mod tests {
    use super::ExecutionConfig;
    use crate::market::{Price, Quantity, Side};

    #[test]
    fn applies_spread_slippage_and_fees() {
        let config = ExecutionConfig {
            taker_fee_bps: 10.0,
            slippage_bps: 5.0,
            spread_bps: 10.0,
            ..ExecutionConfig::default()
        };

        assert_eq!(config.fill_price(Price(100.0), Side::Buy), Price(100.1));
        assert_eq!(config.fill_price(Price(100.0), Side::Sell), Price(99.9));
        assert_eq!(config.fee(Price(100.0), Quantity(2.0)), 0.2);
    }
}
