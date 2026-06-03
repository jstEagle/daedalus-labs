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

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VolumeBreakoutConfig {
    pub lookback: usize,
    pub volume_multiplier: f64,
    pub quantity: f64,
}

impl Default for VolumeBreakoutConfig {
    fn default() -> Self {
        Self {
            lookback: 20,
            volume_multiplier: 2.0,
            quantity: 1.0,
        }
    }
}

pub struct VolumeBreakout {
    config: VolumeBreakoutConfig,
    states: Vec<VolumeBreakoutState>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DonchianBreakoutConfig {
    pub lookback: usize,
    pub quantity: f64,
}

impl Default for DonchianBreakoutConfig {
    fn default() -> Self {
        Self {
            lookback: 120,
            quantity: 1.0,
        }
    }
}

pub struct DonchianBreakout {
    config: DonchianBreakoutConfig,
    states: Vec<DonchianState>,
}

#[derive(Clone, Debug)]
struct DonchianState {
    instrument: Instrument,
    highs: VecDeque<f64>,
    lows: VecDeque<f64>,
    long: bool,
}

impl DonchianBreakout {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            DonchianBreakoutConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(config.lookback > 0, "lookback must be positive");
        Ok(Box::new(Self {
            config,
            states: Vec::new(),
        }))
    }
}

impl Strategy for DonchianBreakout {
    fn name(&self) -> &'static str {
        "donchian_breakout"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let state = donchian_state(&mut self.states, &candle.instrument, self.config.lookback);
        let has_full_window = state.highs.len() == self.config.lookback;
        let previous_high = has_full_window
            .then(|| state.highs.iter().copied().reduce(f64::max))
            .flatten();
        let previous_low = has_full_window
            .then(|| state.lows.iter().copied().reduce(f64::min))
            .flatten();

        if state.highs.len() == self.config.lookback {
            state.highs.pop_front();
            state.lows.pop_front();
        }
        state.highs.push_back(candle.high.0);
        state.lows.push_back(candle.low.0);

        let (Some(channel_high), Some(channel_low)) = (previous_high, previous_low) else {
            return Decision::Hold;
        };

        let side = if !state.long && candle.close.0 > channel_high {
            state.long = true;
            Some(Side::Buy)
        } else if state.long && candle.close.0 < channel_low {
            state.long = false;
            Some(Side::Sell)
        } else {
            None
        };

        side.map_or(Decision::Hold, |side| {
            Decision::Order(Order::market(
                crate::execution::OrderId(context.next_order_id),
                candle.open_time,
                candle.instrument.clone(),
                side,
                Quantity(self.config.quantity),
            ))
        })
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RsiMeanReversionConfig {
    pub period: usize,
    pub oversold: f64,
    pub exit_rsi: f64,
    pub quantity: f64,
}

impl Default for RsiMeanReversionConfig {
    fn default() -> Self {
        Self {
            period: 14,
            oversold: 30.0,
            exit_rsi: 55.0,
            quantity: 1.0,
        }
    }
}

pub struct RsiMeanReversion {
    config: RsiMeanReversionConfig,
    states: Vec<RsiState>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SmaTrendConfig {
    pub lookback: usize,
    pub entry_bps: f64,
    pub exit_bps: f64,
    pub quantity: f64,
}

impl Default for SmaTrendConfig {
    fn default() -> Self {
        Self {
            lookback: 720,
            entry_bps: 10.0,
            exit_bps: 10.0,
            quantity: 1.0,
        }
    }
}

pub struct SmaTrend {
    config: SmaTrendConfig,
    states: Vec<SmaTrendState>,
}

#[derive(Clone, Debug)]
struct SmaTrendState {
    instrument: Instrument,
    closes: VecDeque<f64>,
    close_sum: f64,
    long: bool,
}

impl SmaTrend {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            SmaTrendConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(config.lookback > 0, "lookback must be positive");
        anyhow::ensure!(
            config.entry_bps >= 0.0 && config.exit_bps >= 0.0,
            "entry_bps and exit_bps must be non-negative"
        );
        Ok(Box::new(Self {
            config,
            states: Vec::new(),
        }))
    }
}

impl Strategy for SmaTrend {
    fn name(&self) -> &'static str {
        "sma_trend"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let state = sma_trend_state(&mut self.states, &candle.instrument, self.config.lookback);
        let previous_average = if state.closes.len() == self.config.lookback {
            Some(state.close_sum / self.config.lookback as f64)
        } else {
            None
        };
        if state.closes.len() == self.config.lookback
            && let Some(removed) = state.closes.pop_front()
        {
            state.close_sum -= removed;
        }
        state.closes.push_back(candle.close.0);
        state.close_sum += candle.close.0;

        let Some(average) = previous_average else {
            return Decision::Hold;
        };
        let entry = average * (1.0 + self.config.entry_bps / 10_000.0);
        let exit = average * (1.0 - self.config.exit_bps / 10_000.0);
        let side = if !state.long && candle.close.0 > entry {
            state.long = true;
            Some(Side::Buy)
        } else if state.long && candle.close.0 < exit {
            state.long = false;
            Some(Side::Sell)
        } else {
            None
        };

        side.map_or(Decision::Hold, |side| {
            Decision::Order(Order::market(
                crate::execution::OrderId(context.next_order_id),
                candle.open_time,
                candle.instrument.clone(),
                side,
                Quantity(self.config.quantity),
            ))
        })
    }
}

#[derive(Clone, Debug)]
struct RsiState {
    instrument: Instrument,
    previous_close: Option<f64>,
    gains: VecDeque<f64>,
    losses: VecDeque<f64>,
    gain_sum: f64,
    loss_sum: f64,
    long: bool,
}

impl RsiMeanReversion {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            RsiMeanReversionConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(config.period > 0, "period must be positive");
        anyhow::ensure!(
            config.oversold > 0.0 && config.oversold < config.exit_rsi && config.exit_rsi < 100.0,
            "RSI thresholds must satisfy 0 < oversold < exit_rsi < 100"
        );
        Ok(Box::new(Self {
            config,
            states: Vec::new(),
        }))
    }
}

impl Strategy for RsiMeanReversion {
    fn name(&self) -> &'static str {
        "rsi_mean_reversion"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let state = rsi_state(&mut self.states, &candle.instrument, self.config.period);
        let Some(previous_close) = state.previous_close.replace(candle.close.0) else {
            return Decision::Hold;
        };

        let change = candle.close.0 - previous_close;
        let gain = change.max(0.0);
        let loss = (-change).max(0.0);
        if state.gains.len() == self.config.period {
            if let Some(removed) = state.gains.pop_front() {
                state.gain_sum -= removed;
            }
            if let Some(removed) = state.losses.pop_front() {
                state.loss_sum -= removed;
            }
        }
        state.gains.push_back(gain);
        state.losses.push_back(loss);
        state.gain_sum += gain;
        state.loss_sum += loss;

        if state.gains.len() < self.config.period {
            return Decision::Hold;
        }

        let rsi = if state.loss_sum == 0.0 {
            100.0
        } else {
            let relative_strength = state.gain_sum / state.loss_sum;
            100.0 - 100.0 / (1.0 + relative_strength)
        };

        let side = if !state.long && rsi <= self.config.oversold {
            state.long = true;
            Some(Side::Buy)
        } else if state.long && rsi >= self.config.exit_rsi {
            state.long = false;
            Some(Side::Sell)
        } else {
            None
        };

        side.map_or(Decision::Hold, |side| {
            Decision::Order(Order::market(
                crate::execution::OrderId(context.next_order_id),
                candle.open_time,
                candle.instrument.clone(),
                side,
                Quantity(self.config.quantity),
            ))
        })
    }
}

#[derive(Clone, Debug)]
struct VolumeBreakoutState {
    instrument: Instrument,
    volumes: VecDeque<f64>,
    volume_sum: f64,
    long: bool,
}

impl VolumeBreakout {
    fn from_value(value: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let config = if value.is_null() {
            VolumeBreakoutConfig::default()
        } else {
            serde_json::from_value(value)?
        };
        anyhow::ensure!(config.lookback > 0, "lookback must be positive");
        anyhow::ensure!(
            config.volume_multiplier > 0.0,
            "volume_multiplier must be positive"
        );
        Ok(Box::new(Self {
            config,
            states: Vec::new(),
        }))
    }
}

impl Strategy for VolumeBreakout {
    fn name(&self) -> &'static str {
        "volume_breakout"
    }

    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision {
        let MarketEvent::Candle(candle) = event else {
            return Decision::Hold;
        };
        let state =
            volume_breakout_state(&mut self.states, &candle.instrument, self.config.lookback);
        let previous_average = if state.volumes.len() == self.config.lookback {
            Some(state.volume_sum / self.config.lookback as f64)
        } else {
            None
        };

        if state.volumes.len() == self.config.lookback
            && let Some(removed) = state.volumes.pop_front()
        {
            state.volume_sum -= removed;
        }
        state.volumes.push_back(candle.volume.0);
        state.volume_sum += candle.volume.0;

        let Some(average_volume) = previous_average else {
            return Decision::Hold;
        };
        let volume_spike = candle.volume.0 >= average_volume * self.config.volume_multiplier;
        if !volume_spike {
            return Decision::Hold;
        }

        let green_candle = candle.close.0 > candle.open.0;
        let red_candle = candle.close.0 < candle.open.0;
        let side = if green_candle && !state.long {
            state.long = true;
            Some(Side::Buy)
        } else if red_candle && state.long {
            state.long = false;
            Some(Side::Sell)
        } else {
            None
        };

        side.map_or(Decision::Hold, |side| {
            Decision::Order(Order::market(
                crate::execution::OrderId(context.next_order_id),
                candle.open_time,
                candle.instrument.clone(),
                side,
                Quantity(self.config.quantity),
            ))
        })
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

fn sma_trend_state<'a>(
    states: &'a mut Vec<SmaTrendState>,
    instrument: &Instrument,
    lookback: usize,
) -> &'a mut SmaTrendState {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index];
    }

    states.push(SmaTrendState {
        instrument: instrument.clone(),
        closes: VecDeque::with_capacity(lookback),
        close_sum: 0.0,
        long: false,
    });
    states.last_mut().expect("state inserted")
}

fn donchian_state<'a>(
    states: &'a mut Vec<DonchianState>,
    instrument: &Instrument,
    lookback: usize,
) -> &'a mut DonchianState {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index];
    }

    states.push(DonchianState {
        instrument: instrument.clone(),
        highs: VecDeque::with_capacity(lookback),
        lows: VecDeque::with_capacity(lookback),
        long: false,
    });
    states.last_mut().expect("state inserted")
}

fn rsi_state<'a>(
    states: &'a mut Vec<RsiState>,
    instrument: &Instrument,
    period: usize,
) -> &'a mut RsiState {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index];
    }

    states.push(RsiState {
        instrument: instrument.clone(),
        previous_close: None,
        gains: VecDeque::with_capacity(period),
        losses: VecDeque::with_capacity(period),
        gain_sum: 0.0,
        loss_sum: 0.0,
        long: false,
    });
    states.last_mut().expect("state inserted")
}

fn volume_breakout_state<'a>(
    states: &'a mut Vec<VolumeBreakoutState>,
    instrument: &Instrument,
    lookback: usize,
) -> &'a mut VolumeBreakoutState {
    if let Some(index) = states
        .iter()
        .position(|state| state.instrument == *instrument)
    {
        return &mut states[index];
    }

    states.push(VolumeBreakoutState {
        instrument: instrument.clone(),
        volumes: VecDeque::with_capacity(lookback),
        volume_sum: 0.0,
        long: false,
    });
    states.last_mut().expect("state inserted")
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
            name: "volume_breakout",
            description: "Buy green candles and exit red candles when volume spikes above a rolling average.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        VolumeBreakout::from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "donchian_breakout",
            description: "Buy closes above the rolling high and exit closes below the rolling low.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        DonchianBreakout::from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "rsi_mean_reversion",
            description: "Buy oversold RSI and exit when RSI recovers.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        RsiMeanReversion::from_value,
    );
    registry.register(
        StrategyDescriptor {
            name: "sma_trend",
            description: "Buy above a rolling SMA and exit below it using configurable hysteresis.",
            supports_event_driven: true,
            supports_batch: true,
            supported_markets: vec![MarketType::Spot, MarketType::Perpetual],
            report_channels: Vec::new(),
        },
        SmaTrend::from_value,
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
        Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity, Side,
        Symbol, Timeframe, Timestamp,
    };
    use crate::strategy::Decision;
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
            quote_volume: None,
            trades: Some(1),
            taker_buy_base_volume: None,
            taker_buy_quote_volume: None,
            quality: DataQuality::clean(),
        })
    }

    fn candle_with(ts: i64, open: f64, close: f64, volume: f64) -> MarketEvent {
        MarketEvent::Candle(Candle {
            instrument: Instrument::new(
                Exchange::new("binance"),
                Symbol::new("BTCUSDT"),
                MarketType::Spot,
            ),
            timeframe: Timeframe::OneMinute,
            open_time: Timestamp(ts),
            close_time: Timestamp(ts + 59_999),
            open: Price(open),
            high: Price(open.max(close)),
            low: Price(open.min(close)),
            close: Price(close),
            volume: Quantity(volume),
            quote_volume: None,
            trades: Some(1),
            taker_buy_base_volume: None,
            taker_buy_quote_volume: None,
            quality: DataQuality::clean(),
        })
    }

    #[test]
    fn registry_constructs_builtin_strategies() {
        let registry = built_in_registry();
        assert_eq!(registry.descriptors().len(), 9);
        assert!(
            registry
                .create("buy_and_hold", serde_json::Value::Null)
                .is_ok()
        );
        assert!(registry.create("missing", serde_json::Value::Null).is_err());
    }

    #[test]
    fn volume_breakout_buys_green_volume_spike_and_sells_red_spike() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "volume_breakout",
                serde_json::json!({"lookback": 2, "volume_multiplier": 2.0, "quantity": 0.5}),
            )
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert_eq!(
            strategy.on_event(&candle_with(1, 100.0, 101.0, 10.0), &context),
            Decision::Hold
        );
        assert_eq!(
            strategy.on_event(&candle_with(2, 101.0, 102.0, 10.0), &context),
            Decision::Hold
        );
        let Decision::Order(buy) = strategy.on_event(&candle_with(3, 102.0, 103.0, 25.0), &context)
        else {
            panic!("expected buy");
        };
        assert_eq!(buy.side, Side::Buy);

        let Decision::Order(sell) =
            strategy.on_event(&candle_with(4, 103.0, 101.0, 80.0), &context)
        else {
            panic!("expected sell");
        };
        assert_eq!(sell.side, Side::Sell);
    }

    #[test]
    fn donchian_breakout_buys_breakout_and_sells_breakdown() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "donchian_breakout",
                serde_json::json!({"lookback": 2, "quantity": 0.5}),
            )
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert_eq!(
            strategy.on_event(&candle_with(1, 100.0, 101.0, 10.0), &context),
            Decision::Hold
        );
        assert_eq!(
            strategy.on_event(&candle_with(2, 101.0, 102.0, 10.0), &context),
            Decision::Hold
        );
        let Decision::Order(buy) = strategy.on_event(&candle_with(3, 102.0, 104.0, 10.0), &context)
        else {
            panic!("expected buy");
        };
        assert_eq!(buy.side, Side::Buy);
        let Decision::Order(sell) = strategy.on_event(&candle_with(4, 104.0, 99.0, 10.0), &context)
        else {
            panic!("expected sell");
        };
        assert_eq!(sell.side, Side::Sell);
    }

    #[test]
    fn rsi_mean_reversion_buys_oversold_and_sells_recovery() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "rsi_mean_reversion",
                serde_json::json!({"period": 2, "oversold": 30.0, "exit_rsi": 55.0, "quantity": 0.5}),
            )
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert_eq!(
            strategy.on_event(&candle_with(1, 100.0, 100.0, 10.0), &context),
            Decision::Hold
        );
        assert_eq!(
            strategy.on_event(&candle_with(2, 100.0, 99.0, 10.0), &context),
            Decision::Hold
        );
        let Decision::Order(buy) = strategy.on_event(&candle_with(3, 99.0, 98.0, 10.0), &context)
        else {
            panic!("expected buy");
        };
        assert_eq!(buy.side, Side::Buy);
        let Decision::Order(sell) = strategy.on_event(&candle_with(4, 98.0, 102.0, 10.0), &context)
        else {
            panic!("expected sell");
        };
        assert_eq!(sell.side, Side::Sell);
    }

    #[test]
    fn sma_trend_buys_above_average_and_sells_below_average() {
        let registry = built_in_registry();
        let mut strategy = registry
            .create(
                "sma_trend",
                serde_json::json!({"lookback": 2, "entry_bps": 0.0, "exit_bps": 0.0, "quantity": 0.5}),
            )
            .expect("strategy");
        let context = StrategyContext { next_order_id: 1 };
        assert_eq!(
            strategy.on_event(&candle_with(1, 100.0, 100.0, 10.0), &context),
            Decision::Hold
        );
        assert_eq!(
            strategy.on_event(&candle_with(2, 100.0, 102.0, 10.0), &context),
            Decision::Hold
        );
        let Decision::Order(buy) = strategy.on_event(&candle_with(3, 102.0, 104.0, 10.0), &context)
        else {
            panic!("expected buy");
        };
        assert_eq!(buy.side, Side::Buy);
        let Decision::Order(sell) = strategy.on_event(&candle_with(4, 104.0, 99.0, 10.0), &context)
        else {
            panic!("expected sell");
        };
        assert_eq!(sell.side, Side::Sell);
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
