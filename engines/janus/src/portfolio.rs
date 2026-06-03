use crate::{
    execution::{Order, OrderId},
    market::{Instrument, MarketEvent, MarketType, Price, Quantity, Side, Symbol, Timestamp},
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AccountingKind {
    Spot,
    Perpetual,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct AccountConfig {
    pub accounting_kind: AccountingKind,
    pub initial_cash: f64,
}

impl Default for AccountConfig {
    fn default() -> Self {
        Self {
            accounting_kind: AccountingKind::Spot,
            initial_cash: 10_000.0,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Fill {
    pub order_id: OrderId,
    pub timestamp: Timestamp,
    pub instrument: Instrument,
    pub side: Side,
    pub price: Price,
    pub quantity: Quantity,
    pub fee: f64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Position {
    pub quantity: f64,
    pub average_entry: f64,
    pub realized_pnl: f64,
}

impl Position {
    fn apply_fill(&mut self, side: Side, price: Price, quantity: Quantity) -> f64 {
        let signed_quantity = side.sign() * quantity.0;
        let old_quantity = self.quantity;
        let new_quantity = old_quantity + signed_quantity;
        if old_quantity == 0.0 || old_quantity.signum() == signed_quantity.signum() {
            let gross = self.average_entry * old_quantity.abs() + price.0 * quantity.0;
            self.quantity = new_quantity;
            self.average_entry = gross / self.quantity.abs();
            return 0.0;
        }

        let closed_quantity = old_quantity.abs().min(quantity.0);
        let realized = match side {
            Side::Buy => (self.average_entry - price.0) * closed_quantity,
            Side::Sell => (price.0 - self.average_entry) * closed_quantity,
        };

        self.realized_pnl += realized;
        self.quantity = new_quantity;

        if new_quantity == 0.0 {
            self.average_entry = 0.0;
        } else if new_quantity.signum() != old_quantity.signum() {
            self.average_entry = price.0;
        }

        realized
    }

    #[must_use]
    pub fn unrealized_pnl(&self, mark: Price) -> f64 {
        if self.quantity > 0.0 {
            (mark.0 - self.average_entry) * self.quantity
        } else if self.quantity < 0.0 {
            (self.average_entry - mark.0) * self.quantity.abs()
        } else {
            0.0
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PositionSnapshot {
    pub symbol: Symbol,
    pub quantity: f64,
    pub average_entry: f64,
    pub mark_price: f64,
    pub realized_pnl: f64,
    pub unrealized_pnl: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Portfolio {
    config: AccountConfig,
    cash: f64,
    positions: BTreeMap<Instrument, Position>,
    marks: BTreeMap<Instrument, Price>,
    fills: Vec<Fill>,
    total_fees: f64,
    realized_pnl: f64,
    cached_unrealized_pnl: f64,
    cached_gross_exposure: f64,
    cached_net_exposure: f64,
}

impl Portfolio {
    #[must_use]
    pub fn new(config: AccountConfig) -> Self {
        Self {
            cash: config.initial_cash,
            config,
            positions: BTreeMap::new(),
            marks: BTreeMap::new(),
            fills: Vec::new(),
            total_fees: 0.0,
            realized_pnl: 0.0,
            cached_unrealized_pnl: 0.0,
            cached_gross_exposure: 0.0,
            cached_net_exposure: 0.0,
        }
    }

    #[must_use]
    pub fn cash(&self) -> f64 {
        self.cash
    }

    #[must_use]
    pub fn fills(&self) -> &[Fill] {
        &self.fills
    }

    #[must_use]
    pub fn realized_pnl(&self) -> f64 {
        self.realized_pnl
    }

    #[must_use]
    pub fn total_fees(&self) -> f64 {
        self.total_fees
    }

    #[must_use]
    pub fn position_quantity(&self, instrument: &Instrument) -> f64 {
        self.positions
            .get(instrument)
            .map_or(0.0, |position| position.quantity)
    }

    pub fn observe(&mut self, event: &MarketEvent) {
        match event {
            MarketEvent::Candle(candle) => {
                self.observe_candle(&candle.instrument, candle.reference_price());
            }
            MarketEvent::FundingRate(funding) => {
                if funding.instrument.market_type == MarketType::Perpetual
                    && let (Some(position), Some(mark)) = (
                        self.positions.get(&funding.instrument),
                        self.marks.get(&funding.instrument),
                    )
                {
                    let payment = -position.quantity * mark.0 * funding.rate;
                    self.cash += payment;
                    self.realized_pnl += payment;
                }
            }
        }
    }

    pub fn apply_fill(&mut self, order: Order, timestamp: Timestamp, price: Price, fee: f64) {
        let notional = price.0 * order.quantity.0;
        match self.config.accounting_kind {
            AccountingKind::Spot => match order.side {
                Side::Buy => self.cash -= notional + fee,
                Side::Sell => self.cash += notional - fee,
            },
            AccountingKind::Perpetual => {
                self.cash -= fee;
            }
        }

        let instrument = order.instrument.clone();
        let position = self.positions.entry(instrument).or_default();
        let old_position = *position;
        let mark = self.marks.get(&order.instrument).copied();
        if let Some(mark) = mark {
            let (unrealized, gross, net) =
                Self::contribution(self.config.accounting_kind, &old_position, mark);
            self.cached_unrealized_pnl -= unrealized;
            self.cached_gross_exposure -= gross;
            self.cached_net_exposure -= net;
        }
        let realized = position.apply_fill(order.side, price, order.quantity);
        let new_position = *position;
        if let Some(mark) = mark {
            let (unrealized, gross, net) =
                Self::contribution(self.config.accounting_kind, &new_position, mark);
            self.cached_unrealized_pnl += unrealized;
            self.cached_gross_exposure += gross;
            self.cached_net_exposure += net;
        }
        self.realized_pnl += realized - fee;
        self.total_fees += fee;
        self.fills.push(Fill {
            order_id: order.id,
            timestamp,
            instrument: order.instrument,
            side: order.side,
            price,
            quantity: order.quantity,
            fee,
        });
    }

    #[must_use]
    pub fn mark_to_market(&self) -> f64 {
        self.cash + self.cached_unrealized_pnl
    }

    #[must_use]
    pub fn unrealized_pnl(&self) -> f64 {
        self.cached_unrealized_pnl
    }

    #[must_use]
    pub fn gross_exposure(&self) -> f64 {
        self.cached_gross_exposure
    }

    #[must_use]
    pub fn net_exposure(&self) -> f64 {
        self.cached_net_exposure
    }

    #[must_use]
    pub fn position_snapshots(&self) -> Vec<PositionSnapshot> {
        self.positions
            .iter()
            .map(|(instrument, position)| {
                let mark = self.marks.get(instrument).copied().unwrap_or(Price(0.0));
                PositionSnapshot {
                    symbol: instrument.symbol.clone(),
                    quantity: position.quantity,
                    average_entry: position.average_entry,
                    mark_price: mark.0,
                    realized_pnl: position.realized_pnl,
                    unrealized_pnl: position.unrealized_pnl(mark),
                }
            })
            .collect()
    }

    fn observe_candle(&mut self, instrument: &Instrument, mark: Price) {
        let position = self.positions.get(instrument).copied();
        if let Some(position) = position
            && let Some(old_mark) = self.marks.get(instrument).copied()
        {
            let (unrealized, gross, net) =
                Self::contribution(self.config.accounting_kind, &position, old_mark);
            self.cached_unrealized_pnl -= unrealized;
            self.cached_gross_exposure -= gross;
            self.cached_net_exposure -= net;
        }

        if let Some(existing_mark) = self.marks.get_mut(instrument) {
            *existing_mark = mark;
        } else {
            self.marks.insert(instrument.clone(), mark);
        }

        if let Some(position) = position {
            let (unrealized, gross, net) =
                Self::contribution(self.config.accounting_kind, &position, mark);
            self.cached_unrealized_pnl += unrealized;
            self.cached_gross_exposure += gross;
            self.cached_net_exposure += net;
        }
    }

    fn contribution(
        accounting_kind: AccountingKind,
        position: &Position,
        mark: Price,
    ) -> (f64, f64, f64) {
        let unrealized = match accounting_kind {
            AccountingKind::Spot => position.quantity * mark.0,
            AccountingKind::Perpetual => position.unrealized_pnl(mark),
        };
        let gross = position.quantity.abs() * mark.0;
        let net = position.quantity * mark.0;
        (unrealized, gross, net)
    }
}

impl Default for Portfolio {
    fn default() -> Self {
        Self::new(AccountConfig::default())
    }
}

#[cfg(test)]
mod tests {
    use super::{AccountConfig, AccountingKind, Portfolio};
    use crate::{
        execution::{Order, OrderId},
        market::{
            Candle, DataQuality, Exchange, FundingRate, Instrument, MarketEvent, MarketType, Price,
            Quantity, Side, Symbol, Timeframe, Timestamp,
        },
    };

    fn instrument(market_type: MarketType) -> Instrument {
        Instrument::new(
            Exchange::new("binance"),
            Symbol::new("BTCUSDT"),
            market_type,
        )
    }

    #[test]
    fn accounts_spot_cash_and_mark_value() {
        let instrument = instrument(MarketType::Spot);
        let mut portfolio = Portfolio::new(AccountConfig::default());
        let order = Order::market(
            OrderId(1),
            Timestamp(1),
            instrument.clone(),
            Side::Buy,
            Quantity(2.0),
        );
        portfolio.apply_fill(order, Timestamp(1), Price(100.0), 1.0);
        assert_eq!(portfolio.cash(), 9_799.0);
        assert_eq!(portfolio.position_quantity(&instrument), 2.0);
    }

    #[test]
    fn accounts_perp_realized_pnl_without_notional_cash_movement() {
        let instrument = instrument(MarketType::Perpetual);
        let mut portfolio = Portfolio::new(AccountConfig {
            accounting_kind: AccountingKind::Perpetual,
            initial_cash: 1_000.0,
        });
        let buy = Order::market(
            OrderId(1),
            Timestamp(1),
            instrument.clone(),
            Side::Buy,
            Quantity(1.0),
        );
        let sell = Order::market(
            OrderId(2),
            Timestamp(2),
            instrument,
            Side::Sell,
            Quantity(1.0),
        );

        portfolio.apply_fill(buy, Timestamp(1), Price(100.0), 0.1);
        portfolio.apply_fill(sell, Timestamp(2), Price(110.0), 0.1);

        assert_eq!(portfolio.cash(), 999.8);
        assert_eq!(portfolio.realized_pnl(), 9.8);
    }

    #[test]
    fn accounts_perp_long_reduction_without_flipping() {
        let instrument = instrument(MarketType::Perpetual);
        let mut portfolio = Portfolio::new(AccountConfig {
            accounting_kind: AccountingKind::Perpetual,
            initial_cash: 1_000.0,
        });
        portfolio.apply_fill(
            Order::market(
                OrderId(1),
                Timestamp(1),
                instrument.clone(),
                Side::Buy,
                Quantity(2.0),
            ),
            Timestamp(1),
            Price(100.0),
            0.0,
        );
        portfolio.apply_fill(
            Order::market(
                OrderId(2),
                Timestamp(2),
                instrument.clone(),
                Side::Sell,
                Quantity(1.0),
            ),
            Timestamp(2),
            Price(110.0),
            0.0,
        );

        assert_eq!(portfolio.position_quantity(&instrument), 1.0);
        assert_eq!(portfolio.realized_pnl(), 10.0);
    }

    #[test]
    fn accounts_perp_long_to_short_flip() {
        let instrument = instrument(MarketType::Perpetual);
        let mut portfolio = Portfolio::new(AccountConfig {
            accounting_kind: AccountingKind::Perpetual,
            initial_cash: 1_000.0,
        });
        portfolio.apply_fill(
            Order::market(
                OrderId(1),
                Timestamp(1),
                instrument.clone(),
                Side::Buy,
                Quantity(1.0),
            ),
            Timestamp(1),
            Price(100.0),
            0.0,
        );
        portfolio.apply_fill(
            Order::market(
                OrderId(2),
                Timestamp(2),
                instrument.clone(),
                Side::Sell,
                Quantity(2.0),
            ),
            Timestamp(2),
            Price(110.0),
            0.0,
        );

        let snapshot = portfolio.position_snapshots().remove(0);
        assert_eq!(portfolio.position_quantity(&instrument), -1.0);
        assert_eq!(snapshot.average_entry, 110.0);
        assert_eq!(portfolio.realized_pnl(), 10.0);
    }

    #[test]
    fn applies_perp_funding_payment_to_cash_and_realized_pnl() {
        let instrument = instrument(MarketType::Perpetual);
        let mut portfolio = Portfolio::new(AccountConfig {
            accounting_kind: AccountingKind::Perpetual,
            initial_cash: 1_000.0,
        });
        portfolio.observe(&MarketEvent::Candle(Candle {
            instrument: instrument.clone(),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(1),
            close_time: Timestamp(2),
            open: Price(100.0),
            high: Price(100.0),
            low: Price(100.0),
            close: Price(100.0),
            volume: Quantity(1.0),
            quote_volume: None,
            trades: Some(1),
            taker_buy_base_volume: None,
            taker_buy_quote_volume: None,
            quality: DataQuality::clean(),
        }));
        portfolio.apply_fill(
            Order::market(
                OrderId(1),
                Timestamp(1),
                instrument.clone(),
                Side::Buy,
                Quantity(1.0),
            ),
            Timestamp(1),
            Price(100.0),
            0.0,
        );
        portfolio.observe(&MarketEvent::FundingRate(FundingRate {
            instrument,
            timestamp: Timestamp(2),
            rate: 0.001,
            quality: DataQuality::clean(),
        }));

        assert_eq!(portfolio.cash(), 999.9);
        assert_eq!(portfolio.realized_pnl(), -0.1);
    }
}
