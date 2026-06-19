import assert from "node:assert/strict";
import test from "node:test";
import { buildHip3UnsignedPayload } from "../../config/hip3-payload";
import { defaultLaunchProfile } from "../../config/launch-profile";

type PayloadAction = ReturnType<typeof buildHip3UnsignedPayload>["unsignedActions"][number];
type RegisterAssetAction = Extract<PayloadAction, { registerAsset: unknown }>;
type SetOpenInterestCapsAction = Extract<PayloadAction, { setOpenInterestCaps: unknown }>;
type SetMarginModesAction = Extract<PayloadAction, { setMarginModes: unknown }>;

function registerAssetAction(actions: readonly PayloadAction[]): RegisterAssetAction {
  const action = actions.find((candidate): candidate is RegisterAssetAction => "registerAsset" in candidate);
  assert.ok(action, "missing registerAsset action");
  return action;
}

function openInterestCapsAction(actions: readonly PayloadAction[]): SetOpenInterestCapsAction {
  const action = actions.find(
    (candidate): candidate is SetOpenInterestCapsAction => "setOpenInterestCaps" in candidate
  );
  assert.ok(action, "missing setOpenInterestCaps action");
  return action;
}

function marginModesAction(actions: readonly PayloadAction[]): SetMarginModesAction {
  const action = actions.find((candidate): candidate is SetMarginModesAction => "setMarginModes" in candidate);
  assert.ok(action, "missing setMarginModes action");
  return action;
}

test("builds HIP-3 deployer actions with variant-correct fields", () => {
  const payload = buildHip3UnsignedPayload(defaultLaunchProfile);
  const actions = payload.unsignedActions;

  assert.equal(payload.chain.chainId, 998);
  assert.equal(payload.status, "unsigned-draft");
  assert.equal(actions[0].type, "perpDeploy");
  assert.ok("registerAsset2" in actions[0]);

  const registerAsset2 = actions[0].registerAsset2;
  assert.equal(registerAsset2.dex, "FRGE");
  assert.deepEqual(registerAsset2.schema, {
    fullName: "ForgePerps Crypto Factors",
    collateralToken: 0
  });
  assert.deepEqual(registerAsset2.assetRequest, {
    coin: "AIIDX",
    szDecimals: 2,
    oraclePx: "100.0",
    marginTableId: 1,
    marginMode: "strictIsolated"
  });
  assert.equal("notionalOiCap" in registerAsset2.assetRequest, false);

  const registerAsset = registerAssetAction(actions.slice(1)).registerAsset;
  assert.deepEqual(registerAsset.assetRequest, {
    coin: "SOLX",
    szDecimals: 2,
    oraclePx: "100.0",
    marginTableId: 1,
    onlyIsolated: true
  });
  assert.equal("marginMode" in registerAsset.assetRequest, false);

  const oiCapAction = openInterestCapsAction(actions);
  assert.deepEqual(oiCapAction.setOpenInterestCaps, [
    ["AIIDX", 1_000_000],
    ["DEXREV", 1_000_000],
    ["SOLX", 1_000_000]
  ]);

  const marginModeAction = marginModesAction(actions);
  assert.deepEqual(marginModeAction.setMarginModes, [
    ["AIIDX", "strictIsolated"],
    ["DEXREV", "strictIsolated"],
    ["SOLX", "strictIsolated"]
  ]);
});

test("surfaces unresolved operator inputs instead of fake signing addresses", () => {
  const payload = buildHip3UnsignedPayload(defaultLaunchProfile);

  assert.match(payload.operatorInputsRequired.maxGasWei, /auction/);
  assert.equal(payload.operatorInputsRequired.feeRecipientAddress, "fee-router-contract");
  assert.equal(payload.operatorInputsRequired.oracleUpdaterAddress, "operator-multisig");
  assert.ok(payload.unresolvedInputsBlockSigning.length >= 3);
});
