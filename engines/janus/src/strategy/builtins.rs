use super::{Decision, Strategy, StrategyContext, StrategyDescriptor, StrategyRegistry};
use crate::{
    execution::Order,
    market::{Instrument, MarketEvent, MarketType, Quantity, Side},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeSet, VecDeque};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BuyAndHoldConfig {
    pub quantity: f64,
}

impl Default for BuyAndHoldConfig {
    fn default() -> Self {
        Self { quantity: 1.0 }
    }
}

pub struct BuyAndHold {
    config: BuyAndHoldConfig,
    bought: BTreeSet<Instrument>,
}

impl BuyAndHold {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            BuyAndHoldConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        Ok(Box::new(Self {
            config,
            bought: BTreeSet::new(),
        }))
    }
}

impl Strategy for BuyAndHold {
    fn name(&self) -> &'static str {
        "buy_and_hold"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        if self.bought.contains(&candle.instrument) {
            return Decision::Hold;
        }
        self.bought.insert(candle.instrument.clone());
        Decision::Order(Order::market(
            crate::execution::OrderId(context.next_order_id),
            candle.open_time,
            candle.instrument.clone(),
            Side::Buy,
            Quantity(self.config.quantity),
        ))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MovingAverageConfig {
    pub fast: usize,
    pub slow: usize,
    pub quantity: f64,
}

impl Default for MovingAverageConfig {
    fn default() -> Self {
        Self {
            fast: 3,
            slow: 5,
            quantity: 1.0,
        }
    }
}

pub struct MovingAverageCrossover {
    config: MovingAverageConfig,
    states: Vec<MovingAverageState>,
}

#[derive(Clone, Debug)]
struct MovingAverageState {
    instrument: Instrument,
    window: MovingAverageWindow,
    long: bool,
}

#[derive(Clone, Debug)]
struct MovingAverageWindow {
    closes: VecDeque<f64>,
    fast_sum: f64,
    slow_sum: f64,
}

impl MovingAverageWindow {
    fn new(capacity: usize) -> Self {
        Self {
            closes: VecDeque::with_capacity(capacity),
            fast_sum: 0.0,
            slow_sum: 0.0,
        }
    }

    fn push(&mut self, close: f64, fast: usize, slow: usize) {
        if self.closes.len() == slow
            && let Some(removed) = self.closes.pop_front()
        {
            self.slow_sum -= removed;
            if self.closes.len() < fast {
                self.fast_sum -= removed;
            }
        }
        if self.closes.len() >= fast
            && let Some(leaving_fast) = self.closes.get(self.closes.len() - fast)
        {
            self.fast_sum -= *leaving_fast;
        }
        self.closes.push_back(close);
        self.slow_sum += close;
        self.fast_sum += close;
    }
}

impl MovingAverageCrossover {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            MovingAverageConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(
            config.fast > 0 && config.fast < config.slow,
            "fast must be > 0 and < slow"
        );
        Ok(Box::new(Self {
            config,
            states: Vec::new(),
        }))
    }
}

impl Strategy for MovingAverageCrossover {
    fn name(&self) -> &'static str {
        "moving_average_crossover"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let state = moving_average_state(&mut self.states, &candle.instrument, self.config.slow);
        state
            .window
            .push(candle.close.0, self.config.fast, self.config.slow);
        if state.window.closes.len() < self.config.slow {
            return Decision::Hold;
        }

        let fast_average = state.window.fast_sum / self.config.fast as f64;
        let slow_average = state.window.slow_sum / self.config.slow as f64;
        let is_long = state.long;
        let target_long = fast_average > slow_average;
        if target_long == is_long {
            return Decision::Hold;
        }
        state.long = target_long;
        let side = if target_long { Side::Buy } else { Side::Sell };
        Decision::Order(Order::market(
            crate::execution::OrderId(context.next_order_id),
            candle.open_time,
            candle.instrument.clone(),
            side,
            Quantity(self.config.quantity),
        ))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WindowThresholdConfig {
    pub lookback: usize,
    pub threshold_bps: f64,
    pub quantity: f64,
}

impl Default for WindowThresholdConfig {
    fn default() -> Self {
        Self {
            lookback: 5,
            threshold_bps: 100.0,
            quantity: 1.0,
        }
    }
}

struct WindowStrategy {
    name: &'static str,
    config: WindowThresholdConfig,
    states: Vec<WindowState>,
    mean_reversion: bool,
}

#[derive(Clone, Debug)]
struct WindowState {
    instrument: Instrument,
    closes: VecDeque<f64>,
}

impl WindowStrategy {
    fn momentum_from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        Self::from_value("momentum_breakout", value, false)
    }

    fn mean_reversion_from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        Self::from_value("mean_reversion", value, true)
    }

    fn from_value(
        name: &'static str,
        value: Value,
        mean_reversion: bool,
    ) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            WindowThresholdConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(config.lookback > 0, "lookback must be positive");
        Ok(Box::new(Self {
            name,
            config,
            states: Vec::new(),
            mean_reversion,
        }))
    }
}

impl Strategy for WindowStrategy {
    fn name(&self) -> &'static str {
        self.name
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let closes = window_state(&mut self.states, &candle.instrument, self.config.lookback);
        let previous = closes.front().copied();
        closes.push_back(candle.close.0);
        while closes.len() > self.config.lookback {
            closes.pop_front();
        }
        let Some(anchor) = previous else {
            return Decision::Hold;
        };
        if closes.len() < self.config.lookback {
            return Decision::Hold;
        }

        let return_bps = (candle.close.0 / anchor - 1.0) * 10_000.0;
        if return_bps.abs() < self.config.threshold_bps {
            return Decision::Hold;
        }
        let side = if self.mean_reversion {
            if return_bps > 0.0 {
                Side::Sell
            } else {
                Side::Buy
            }
        } else if return_bps > 0.0 {
            Side::Buy
        } else {
            Side::Sell
        };
        Decision::Order(Order::market(
            crate::execution::OrderId(context.next_order_id),
            candle.open_time,
            candle.instrument.clone(),
            side,
            Quantity(self.config.quantity),
        ))
    }
}

fn moving_average_state<'a>(
    states: &'a mut Vec<MovingAverageState>,
    instrument: &Instrument,
    slow: usize,
) -> &'a mut MovingAverageState {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index];
    }

    states.push(MovingAverageState {
        instrument: instrument.clone(),
        window: MovingAverageWindow::new(slow),
        long: false,
    });
    states.last_mut().expect("state inserted")
}

fn window_state<'a>(
    states: &'a mut Vec<WindowState>,
    instrument: &Instrument,
    lookback: usize,
) -> &'a mut VecDeque<f64> {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index].closes;
    }

    states.push(WindowState {
        instrument: instrument.clone(),
        closes: VecDeque::with_capacity(lookback),
    });
    &mut states.last_mut().expect("state inserted").closes
}

pub struct CustomTemplate;

impl CustomTemplate {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        anyhow::ensure!(
            value.is_null() || value.is_object(),
            "custom template config must be an object"
        );
        Ok(Box::new(Self))
    }
}

impl Strategy for CustomTemplate {
    fn name(&self) -> &'static str {
        "custom_template"
    }

    fn on_event(&mut self, _event: &MarketEvent, _context: &StrategyContext) -> Decision {
        Decision::Custom {
            channel: "template".to_owned(),
            payload: serde_json::json!({"message": "replace CustomTemplate with a compiled strategy"}),
            orders: Vec::new(),
        }
    }
}

#[must_use]
pub fn built_in_registry() -> StrategyRegistry {
    let mut registry = StrategyRegistry::new();
    registry.register(
        StrategyDescriptor {
            name: "buy_and_hold",
            description: "Buy a fixed quantity on the first candle for each instrument.",
            supports_event_driven: true,
            supports_batch: false,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        BuyAndHold::from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "moving_average_crossover",
            description: "Toggle long exposure when a fast moving average crosses a slow average.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        MovingAverageCrossover::from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "momentum_breakout",
            description: "Trade in the direction of threshold returns over a lookback window.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        WindowStrategy::momentum_from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "mean_reversion",
            description: "Fade threshold returns over a lookback window.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        WindowStrategy::mean_reversion_from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "custom_template",
            description: "Compiled-in template strategy for adding local research strategies.",
            supports_event_driven: true,
            supports_batch: false,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: vec!["template"],
        },
        CustomTemplate::from_value,
    );
    registry
}

#[cfg(test)]
mod tests {
    use super::built_in_registry;
    use crate::market::{
        Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity,
        Symbol, Timeframe, Timestamp,
    };
    use crate::strategy::StrategyContext;

    fn candle(close: f64) -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new("BTCUSDT"),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(close as i64),
            close_time: Timestamp(close as i64 + 59_999),
            open: Price(close),
            high: Price(close),
            low: Price(close),
            close: Price(close),
            volume: Quantity(1.0),
            trades: Some(1),
            quality: DataQuality::clean(),
        })
    }

    #[test]
    fn registry_constructs_builtin_strategies() {
        let registry = built_in_registry();
        assert_eq!(registry.descriptors().len(), 5);
        assert!(
            registry
                .create("buy_and_hold", serde_json::Value::Null)
                .is_ok()
        );
        assert!(registry.create("missing", serde_json::Value::Null).is_err());
    }

    #[test]
    fn buy_and_hold_buys_once() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create("buy_and_hold", serde_json::json!({"quantity": 2.0}))
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert!(
            !strategy
                .on_event(&candle(100.0), &context)
                .into_parts()
                .0
                .is_empty()
        );
        assert!(
            strategy
                .on_event(&candle(101.0), &context)
                .into_parts()
                .0
                .is_empty()
        );
    }

    #[test]
    fn moving_average_emits_after_window() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "moving_average_crossover",
                serde_json::json!({"fast": 2, "slow": 3, "quantity": 1.0}),
            )
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert!(
            strategy
                .on_event(&candle(100.0), &context)
                .into_parts()
                .0
                .is_empty()
        );
        assert!(
            strategy
                .on_event(&candle(101.0), &context)
                .into_parts()
                .0
                .is_empty()
        );
        assert!(
            !strategy
                .on_event(&candle(103.0), &context)
                .into_parts()
                .0
                .is_empty()
        );
    }
}
