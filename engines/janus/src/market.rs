use serde::{Deserialize, Serialize};
use std::{fmt, str::FromStr};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd, Hash, Serialize, Deserialize)]
pub struct Timestamp(pub i64);

#[derive(Clone, Copy, Debug, PartialEq, PartialOrd, Serialize, Deserialize)]
pub struct Price(pub f64);

impl Price {
    #[must_use]
    pub fn new(value: f64) -> Option<Self> {
        value
            .is_finite()
            .then_some(Self(value))
            .filter(|price| price.0 > 0.0)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, PartialOrd, Serialize, Deserialize)]
pub struct Quantity(pub f64);

impl Quantity {
    #[must_use]
    pub fn new(value: f64) -> Option<Self> {
        value
            .is_finite()
            .then_some(Self(value))
            .filter(|quantity| quantity.0 > 0.0)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Side {
    Buy,
    Sell,
}

impl Side {
    #[must_use]
    pub fn sign(self) -> f64 {
        match self {
            Self::Buy => 1.0,
            Self::Sell => -1.0,
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Hash, Ord, PartialOrd, Serialize, Deserialize)]
pub struct Exchange(Box<str>);

impl Exchange {
    #[must_use]
    pub fn new(value: impl Into<Box<str>>) -> Self {
        Self(value.into())
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for Exchange {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl FromStr for Exchange {
    type Err = std::convert::Infallible;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Ok(Self::new(value))
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Hash, Ord, PartialOrd, Serialize, Deserialize)]
pub struct Symbol(Box<str>);

impl Symbol {
    #[must_use]
    pub fn new(value: impl Into<Box<str>>) -> Self {
        Self(value.into())
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for Symbol {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl FromStr for Symbol {
    type Err = std::convert::Infallible;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Ok(Self::new(value))
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MarketType {
    Spot,
    Perpetual,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash, Ord, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Timeframe {
    OneMinute,
    FiveMinutes,
    FifteenMinutes,
    OneHour,
    OneDay,
}

impl Timeframe {
    #[must_use]
    pub fn as_binance_interval(self) -> &'static str {
        match self {
            Self::OneMinute => "1m",
            Self::FiveMinutes => "5m",
            Self::FifteenMinutes => "15m",
            Self::OneHour => "1h",
            Self::OneDay => "1d",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Hash, Ord, PartialOrd, Serialize, Deserialize)]
pub struct Instrument {
    pub exchange: Exchange,
    pub symbol: Symbol,
    pub market_type: MarketType,
}

impl Instrument {
    #[must_use]
    pub fn new(exchange: Exchange, symbol: Symbol, market_type: MarketType) -> Self {
        Self {
            exchange,
            symbol,
            market_type,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
pub struct DataQuality {
    pub missing: bool,
    pub duplicate: bool,
    pub partial: bool,
    pub synthetic: bool,
    pub exchange_confirmed: bool,
    pub timestamp_issue: bool,
}

impl DataQuality {
    #[must_use]
    pub fn clean() -> Self {
        Self {
            exchange_confirmed: true,
            ..Self::default()
        }
    }

    #[must_use]
    pub fn has_issue(self) -> bool {
        self.missing || self.duplicate || self.partial || self.synthetic || self.timestamp_issue
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Candle {
    pub instrument: Instrument,
    pub timeframe: Timeframe,
    pub open_time: Timestamp,
    pub close_time: Timestamp,
    pub open: Price,
    pub high: Price,
    pub low: Price,
    pub close: Price,
    pub volume: Quantity,
    pub quote_volume: Option<Quantity>,
    pub trades: Option<u64>,
    pub taker_buy_base_volume: Option<Quantity>,
    pub taker_buy_quote_volume: Option<Quantity>,
    pub quality: DataQuality,
}

impl Candle {
    #[must_use]
    pub fn reference_price(&self) -> Price {
        self.close
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FundingRate {
    pub instrument: Instrument,
    pub timestamp: Timestamp,
    pub rate: f64,
    pub quality: DataQuality,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum MarketEvent {
    Candle(Candle),
    FundingRate(FundingRate),
}

impl MarketEvent {
    #[must_use]
    pub fn timestamp(&self) -> Timestamp {
        match self {
            Self::Candle(candle) => candle.open_time,
            Self::FundingRate(funding) => funding.timestamp,
        }
    }

    #[must_use]
    pub fn instrument(&self) -> &Instrument {
        match self {
            Self::Candle(candle) => &candle.instrument,
            Self::FundingRate(funding) => &funding.instrument,
        }
    }

    #[must_use]
    pub fn quality(&self) -> DataQuality {
        match self {
            Self::Candle(candle) => candle.quality,
            Self::FundingRate(funding) => funding.quality,
        }
    }

    #[must_use]
    pub fn candle(candle: Candle) -> Self {
        Self::Candle(candle)
    }
}

#[cfg(test)]
mod tests {
    use super::{DataQuality, Price, Quantity, Timeframe};

    #[test]
    fn rejects_invalid_prices_and_quantities() {
        assert!(Price::new(0.0).is_none());
        assert!(Price::new(f64::NAN).is_none());
        assert!(Quantity::new(-1.0).is_none());
        assert_eq!(Quantity::new(1.5).expect("valid").0, 1.5);
    }

    #[test]
    fn detects_quality_issues() {
        assert!(!DataQuality::clean().has_issue());
        assert!(
            DataQuality {
                missing: true,
                ..DataQuality::clean()
            }
            .has_issue()
        );
    }

    #[test]
    fn maps_timeframes_to_binance_intervals() {
        assert_eq!(Timeframe::OneMinute.as_binance_interval(), "1m");
        assert_eq!(Timeframe::OneDay.as_binance_interval(), "1d");
    }
}
