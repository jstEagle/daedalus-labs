use crate::market::{
    Candle, DataQuality, Exchange, Instrument, MarketEvent, MarketType, Price, Quantity, Symbol,
    Timeframe, Timestamp,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeSet,
    fs::File,
    io::{BufRead, BufReader, Cursor, Read, Write},
    path::{Path, PathBuf},
};
use thiserror::Error;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IngestFormat {
    Csv,
    Json,
    Jsonl,
    Zip,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SourceFormat {
    BinanceKline,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct IngestOptions {
    pub format: IngestFormat,
    pub source_format: SourceFormat,
    pub exchange: Exchange,
    pub symbol: Symbol,
    pub market_type: MarketType,
    pub timeframe: Timeframe,
    pub strict: bool,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct DataCatalog {
    pub events: usize,
    pub instruments: Vec<Instrument>,
    pub start_timestamp: Option<Timestamp>,
    pub end_timestamp: Option<Timestamp>,
    pub quality_issues: usize,
}

#[derive(Debug, Error)]
pub enum IngestError {
    #[error("io error: {0}")]
    Io(String),
    #[error("csv error: {0}")]
    Csv(String),
    #[error("json error: {0}")]
    Json(String),
    #[error("zip error: {0}")]
    Zip(String),
    #[error("invalid record: {0}")]
    InvalidRecord(String),
    #[error("strict mode rejected quality issue at {timestamp}")]
    StrictQuality { timestamp: i64 },
}

impl From<std::io::Error> for IngestError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error.to_string())
    }
}

pub fn load_events(path: &Path, options: &IngestOptions) -> Result<Vec<MarketEvent>, IngestError> {
    let events = match options.format {
        IngestFormat::Csv => load_csv(File::open(path)?, options)?,
        IngestFormat::Json => {
            let reader = File::open(path)?;
            serde_json::from_reader(reader).map_err(|error| IngestError::Json(error.to_string()))?
        }
        IngestFormat::Jsonl => load_jsonl(File::open(path)?)?,
        IngestFormat::Zip => load_zip(path, options)?,
    };
    validate_events(events, options.strict)
}

#[must_use]
pub fn inspect_data(events: &[MarketEvent]) -> DataCatalog {
    let mut instruments = BTreeSet::new();
    let mut start_timestamp = None;
    let mut end_timestamp = None;
    let mut quality_issues = 0usize;

    for event in events {
        instruments.insert(event.instrument().clone());
        start_timestamp = Some(start_timestamp.map_or(event.timestamp(), |ts: Timestamp| {
            Timestamp(ts.0.min(event.timestamp().0))
        }));
        end_timestamp = Some(end_timestamp.map_or(event.timestamp(), |ts: Timestamp| {
            Timestamp(ts.0.max(event.timestamp().0))
        }));
        if event.quality().has_issue() {
            quality_issues += 1;
        }
    }

    DataCatalog {
        events: events.len(),
        instruments: instruments.into_iter().collect(),
        start_timestamp,
        end_timestamp,
        quality_issues,
    }
}

pub fn write_normalized_jsonl(
    events: &[MarketEvent],
    output: &Path,
) -> Result<PathBuf, IngestError> {
    let mut writer = std::io::BufWriter::new(File::create(output)?);
    for event in events {
        serde_json::to_writer(&mut writer, event)
            .map_err(|error| IngestError::Json(error.to_string()))?;
        writer.write_all(b"\n")?;
    }
    Ok(output.to_path_buf())
}

fn load_jsonl(reader: impl Read) -> Result<Vec<MarketEvent>, IngestError> {
    let mut events = Vec::new();
    for line in BufReader::new(reader).lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        let event =
            serde_json::from_str(&line).map_err(|error| IngestError::Json(error.to_string()))?;
        events.push(event);
    }
    Ok(events)
}

fn load_zip(path: &Path, options: &IngestOptions) -> Result<Vec<MarketEvent>, IngestError> {
    let file = File::open(path)?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|error| IngestError::Zip(error.to_string()))?;
    let mut events = Vec::new();
    for index in 0..archive.len() {
        let mut file = archive
            .by_index(index)
            .map_err(|error| IngestError::Zip(error.to_string()))?;
        if !Path::new(file.name())
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("csv"))
        {
            continue;
        }
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes)?;
        events.extend(load_csv(Cursor::new(bytes), options)?);
    }
    Ok(events)
}

fn load_csv(reader: impl Read, options: &IngestOptions) -> Result<Vec<MarketEvent>, IngestError> {
    match options.source_format {
        SourceFormat::BinanceKline => load_binance_kline_csv(reader, options),
    }
}

fn load_binance_kline_csv(
    reader: impl Read,
    options: &IngestOptions,
) -> Result<Vec<MarketEvent>, IngestError> {
    let mut csv = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_reader(reader);
    let mut events = Vec::new();
    for record in csv.records() {
        let record = record.map_err(|error| IngestError::Csv(error.to_string()))?;
        if record
            .get(0)
            .is_some_and(|first| first.eq_ignore_ascii_case("open_time"))
        {
            continue;
        }
        events.push(MarketEvent::Candle(parse_binance_kline_record(
            &record, options,
        )?));
    }
    Ok(events)
}

fn parse_binance_kline_record(
    record: &csv::StringRecord,
    options: &IngestOptions,
) -> Result<Candle, IngestError> {
    if record.len() < 6 {
        return Err(IngestError::InvalidRecord(format!(
            "expected at least 6 kline columns, got {}",
            record.len()
        )));
    }
    let parse_integer = |index: usize| -> Result<i64, IngestError> {
        record
            .get(index)
            .ok_or_else(|| IngestError::InvalidRecord(format!("missing column {index}")))?
            .parse::<i64>()
            .map_err(|error| IngestError::InvalidRecord(error.to_string()))
    };
    let parse_decimal = |index: usize| -> Result<f64, IngestError> {
        record
            .get(index)
            .ok_or_else(|| IngestError::InvalidRecord(format!("missing column {index}")))?
            .parse::<f64>()
            .map_err(|error| IngestError::InvalidRecord(error.to_string()))
    };
    let price = |value: f64| {
        Price::new(value)
            .ok_or_else(|| IngestError::InvalidRecord(format!("invalid price {value}")))
    };
    let quantity = |value: f64| {
        Quantity::new(value)
            .ok_or_else(|| IngestError::InvalidRecord(format!("invalid quantity {value}")))
    };
    let parse_optional_quantity = |index: usize| -> Result<Option<Quantity>, IngestError> {
        record
            .get(index)
            .filter(|value| !value.trim().is_empty())
            .map(|value| {
                value
                    .parse::<f64>()
                    .map_err(|error| IngestError::InvalidRecord(error.to_string()))
                    .and_then(quantity)
            })
            .transpose()
    };
    let normalize_binance_timestamp = |timestamp: i64| {
        if timestamp >= 10_000_000_000_000 {
            timestamp / 1000
        } else {
            timestamp
        }
    };

    Ok(Candle {
        instrument: Instrument::new(
            options.exchange.clone(),
            options.symbol.clone(),
            options.market_type,
        ),
        timeframe: options.timeframe,
        open_time: Timestamp(normalize_binance_timestamp(parse_integer(0)?)),
        close_time: Timestamp(normalize_binance_timestamp(record.get(6).map_or(
            Ok(parse_integer(0)?),
            |value| {
                value
                    .parse::<i64>()
                    .map_err(|error| IngestError::InvalidRecord(error.to_string()))
            },
        )?)),
        open: price(parse_decimal(1)?)?,
        high: price(parse_decimal(2)?)?,
        low: price(parse_decimal(3)?)?,
        close: price(parse_decimal(4)?)?,
        volume: quantity(parse_decimal(5)?)?,
        quote_volume: parse_optional_quantity(7)?,
        trades: record.get(8).and_then(|value| value.parse::<u64>().ok()),
        taker_buy_base_volume: parse_optional_quantity(9)?,
        taker_buy_quote_volume: parse_optional_quantity(10)?,
        quality: DataQuality::clean(),
    })
}

fn validate_events(
    mut events: Vec<MarketEvent>,
    strict: bool,
) -> Result<Vec<MarketEvent>, IngestError> {
    events.sort_by_key(|event| {
        (
            event.timestamp(),
            event.instrument().exchange.clone(),
            event.instrument().symbol.clone(),
        )
    });
    let mut previous_key = None;
    for event in &mut events {
        let key = (event.timestamp(), event.instrument().clone());
        if previous_key.as_ref() == Some(&key) {
            match event {
                MarketEvent::Candle(candle) => candle.quality.duplicate = true,
                MarketEvent::FundingRate(funding) => funding.quality.duplicate = true,
            }
        }
        if strict && event.quality().has_issue() {
            return Err(IngestError::StrictQuality {
                timestamp: event.timestamp().0,
            });
        }
        previous_key = Some(key);
    }
    Ok(events)
}

#[cfg(test)]
mod tests {
    use super::{IngestFormat, IngestOptions, inspect_data, load_csv};
    use crate::market::{Exchange, MarketType, Symbol, Timeframe, Timestamp};

    fn options() -> IngestOptions {
        IngestOptions {
            format: IngestFormat::Csv,
            source_format: super::SourceFormat::BinanceKline,
            exchange: Exchange::new("binance"),
            symbol: Symbol::new("BTCUSDT"),
            market_type: MarketType::Spot,
            timeframe: Timeframe::OneMinute,
            strict: false,
        }
    }

    #[test]
    fn parses_binance_kline_csv() {
        let csv = b"1,100,110,90,105,10,59999,1000,20,4,400,0\n";
        let events = load_csv(&csv[..], &options()).expect("csv");
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].timestamp(), Timestamp(1));
        let crate::market::MarketEvent::Candle(candle) = &events[0] else {
            panic!("expected candle");
        };
        assert_eq!(candle.quote_volume.expect("quote volume").0, 1000.0);
        assert_eq!(
            candle
                .taker_buy_base_volume
                .expect("taker buy base volume")
                .0,
            4.0
        );
        assert_eq!(
            candle
                .taker_buy_quote_volume
                .expect("taker buy quote volume")
                .0,
            400.0
        );
        let catalog = inspect_data(&events);
        assert_eq!(catalog.events, 1);
        assert_eq!(catalog.quality_issues, 0);
    }

    #[test]
    fn normalizes_binance_microsecond_timestamps() {
        let csv = b"1735689600000000,100,110,90,105,10,1735689659999999,1000,20,4,400,0\n";
        let events = load_csv(&csv[..], &options()).expect("csv");
        let crate::market::MarketEvent::Candle(candle) = &events[0] else {
            panic!("expected candle");
        };
        assert_eq!(candle.open_time, Timestamp(1_735_689_600_000));
        assert_eq!(candle.close_time, Timestamp(1_735_689_659_999));
    }

    #[test]
    fn rejects_bad_csv_record() {
        let err = load_csv(&b"1,2\n"[..], &options()).expect_err("invalid");
        assert!(err.to_string().contains("expected at least 6"));
    }
}
