use crate::{
    execution::Order,
    market::{MarketEvent, MarketType},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

mod builtins;

pub use builtins::built_in_registry;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Decision {
    Hold,
    Order(Order),
    Orders(Vec<Order>),
    Custom {
        channel: String,
        payload: Value,
        orders: Vec<Order>,
    },
}

impl Decision {
    #[must_use]
    pub fn orders(mut orders: Vec<Order>) -> Self {
        match orders.len() {
            0 => Self::Hold,
            1 => Self::Order(orders.remove(0)),
            _ => Self::Orders(orders),
        }
    }

    #[must_use]
    pub fn into_parts(self) -> (Vec<Order>, Vec<(String, Value)>) {
        match self {
            Self::Hold => (Vec::new(), Vec::new()),
            Self::Order(order) => (vec![order], Vec::new()),
            Self::Orders(orders) => (orders, Vec::new()),
            Self::Custom {
                channel,
                payload,
                orders,
            } => (orders, vec![(channel, payload)]),
        }
    }
}

pub trait Strategy: Send {
    fn name(&self) -> &'static str;
    fn on_event(&mut self, event: &MarketEvent, context: &StrategyContext) -> Decision;
}

#[derive(Clone, Debug)]
pub struct StrategyContext {
    pub next_order_id: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StrategyDescriptor {
    pub name: &'static str,
    pub description: &'static str,
    pub supports_event_driven: bool,
    pub supports_batch: bool,
    pub supported_markets: Vec<MarketType>,
    pub report_channels: Vec<&'static str>,
}

type StrategyFactory = fn(Value) -> anyhow::Result<Box<dyn Strategy>>;

#[derive(Default)]
pub struct StrategyRegistry {
    descriptors: BTreeMap<&'static str, StrategyDescriptor>,
    factories: BTreeMap<&'static str, StrategyFactory>,
}

impl StrategyRegistry {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register(&mut self, descriptor: StrategyDescriptor, factory: StrategyFactory) {
        self.factories.insert(descriptor.name, factory);
        self.descriptors.insert(descriptor.name, descriptor);
    }

    #[must_use]
    pub fn descriptors(&self) -> Vec<&StrategyDescriptor> {
        self.descriptors.values().collect()
    }

    pub fn create(&self, name: &str, config: Value) -> anyhow::Result<Box<dyn Strategy>> {
        let factory = self
            .factories
            .get(name)
            .ok_or_else(|| anyhow::anyhow!("unknown strategy: {name}"))?;
        factory(config)
    }
}
