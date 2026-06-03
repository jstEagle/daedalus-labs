import json
import tempfile
import unittest
from pathlib import Path

from ml import paper_trade_hyperliquid as paper


class PaperTradeHyperliquidTests(unittest.TestCase):
    def test_model_scoring_returns_probability(self):
        model = json.loads(Path("models/neural-crypto-expanded-working-model.json").read_text())
        row = [mean for mean in model["normalization"]["means"]]
        score, probability = paper.model_score(model, row)
        self.assertTrue(-40.0 < score < 40.0)
        self.assertGreaterEqual(probability, 0.0)
        self.assertLessEqual(probability, 1.0)

    def test_feature_row_matches_model_width(self):
        model = json.loads(Path("models/neural-crypto-expanded-working-model.json").read_text())
        closes = [100.0 + index for index in range(600)]
        row = paper.feature_row(
            feature_names=model["feature_names"],
            symbol="BTCUSDT",
            closes=closes,
            btc_closes=closes,
        )
        self.assertEqual(len(row), len(model["feature_names"]))
        self.assertEqual(row[model["feature_names"].index("symbol_BTCUSDT")], 1.0)

    def test_paper_fills_update_cash_and_position(self):
        state = {"cash_usd": 1000.0, "positions": {}}
        next_state, fills = paper.apply_paper_fills(
            state=state,
            targets={"BTCUSDT": 1.0},
            mids_by_symbol={"BTCUSDT": 100.0},
            fee_bps=10.0,
            slippage_bps=0.0,
        )
        self.assertEqual(len(fills), 1)
        self.assertAlmostEqual(next_state["positions"]["BTCUSDT"], 10.0)
        self.assertAlmostEqual(next_state["cash_usd"], -1.0)

    def test_state_initializes_from_config(self):
        with tempfile.TemporaryDirectory() as directory:
            config = {
                "state_path": str(Path(directory) / "missing-state.json"),
                "starting_equity_usd": 1234.0,
            }
            state = paper.load_state(config)
            self.assertEqual(state["cash_usd"], 1234.0)
            self.assertEqual(state["positions"], {})


if __name__ == "__main__":
    unittest.main()
