// House money's own rules (seats, funds, margin, perps, stops) on a surfpool fork of mainnet, with a
// throwaway key standing in for the engine wallet. Nothing is sent to a public cluster.
import * as anchor from '@coral-xyz/anchor';
import { Program } from '@coral-xyz/anchor';
import { expect } from 'chai';
import { describe, it, before, after } from 'mocha';
import { ComputeBudgetProgram, Keypair, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { Bounded } from '../target/types/bounded';
import { localSignerEnv } from './scripts/local-signers.cjs';
import { encodeValue } from './flows/documents';

const owner = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(process.env.ANCHOR_WALLET!, 'utf8'))));
Object.assign(process.env, localSignerEnv(owner.publicKey.toBase58()));
/* eslint-disable @typescript-eslint/no-var-requires */
require('./support/discovery-planner-bootstrap.cjs');
const { createApp, createLocalOnchainHelpers, deriveAppPda } = require('./e2e-test-utils');
const { Surfnet, USDC_MINT } = require('./flows/chain');
const { sendSetDocuments } = require('./flows/writer');
const { deriveEscrowPda, derivePDAAccountPda } = require('../src/remaining-accounts-extractor');
const { phoenixExchangeAccountsProvider, phoenixStopLossAccountProvider } = require('../src/phoenix-perps-plugin-stuff/phoenix-stop-loss-accounts-provider');

const APP = 'housemoney-stops-test';
const ESCROW_APP = 'phoenix-perps-escrow-test';
const PHOENIX = new PublicKey('EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih');
const GLOBAL_CONFIG = new PublicKey('2zskx2iyCvb6Stg7RBZkt1f6MrF4dpYtMG3yMvKwqtUZ');
const KEEPER_PERMISSION = new PublicKey('7rW9E2Jr12jn2LkpLZnvra1FKrdiVoCAP2EoJX1Ah3kM');
const SOL_MARKET = '71Si24E4uc3oCaPbPZTozC1ptSNNqygjjebxSmErSsC2';
const SPLINE = PublicKey.findProgramAddressSync([Buffer.from('spline'), new PublicKey(SOL_MARKET).toBuffer()], PHOENIX)[0];
const DOLLAR = 100n;
const SEAT = 'seat1';

const real = JSON.parse(readFileSync(process.env.HM_POLICY!, 'utf8'));
const KEEP = ['seats/$seatId', 'funds/$seatId', 'margin/$acct/m/$n', 'perps/$acct/p/$n', 'stops/$acct/s/$n'];
// The platform fills @const before the chain sees a rule; here the engine is the throwaway key.
const policy: any = {};
for (const key of KEEP) policy[key] = JSON.parse(JSON.stringify(real[key]).split('@const.ENGINE').join(JSON.stringify(JSON.stringify(owner.publicKey.toBase58())).slice(1, -1)));
const fieldType = (collection: string, field: string) => String(real[collection].fields[field]).replace(/[!?]/g, '');

function decodeStops(data: Buffer) {
    const slot = (at: number) => ({ triggerPrice: data.readBigUInt64LE(at + 8), executionPrice: data.readBigUInt64LE(at + 16), tradeSize: data.readBigUInt64LE(at + 24), sequence: data[at + 40], flags: data[at + 41] });
    return { greaterThan: slot(8), lessThan: slot(88), funder: new PublicKey(data.subarray(192, 224)).toBase58() };
}

describe('House money stops on a mainnet fork', function () {
    const provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);
    const program = anchor.workspace.Bounded as Program<Bounded>;
    const { updateLocalPolicy } = createLocalOnchainHelpers(provider, program);
    const port = Number(new URL(provider.connection.rpcEndpoint).port);
    const surfnet = new Surfnet({ port, genesisWallet: owner.publicKey, datasourceUrl: process.env.SURFNET_DATASOURCE_URL, deferDatasourceAccounts: true });
    const seat = derivePDAAccountPda(APP, SEAT, program.programId) as PublicKey;
    const house = derivePDAAccountPda(APP, 'house', program.programId) as PublicKey;
    const traderOf = (authority: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from('trader'), authority.toBuffer(), Buffer.from([0, 0])], PHOENIX)[0];
    const trader = traderOf(seat);
    const escrowTrader = traderOf(deriveEscrowPda(ESCROW_APP, program.programId));
    let stopAccount: PublicKey;
    let freshTrader: Buffer = Buffer.alloc(0);
    let freshLamports = 0;
    const signUp = async (key: PublicKey, data: Buffer, lamports: number, signedUp: Buffer) => {
        data[96] = signedUp[96]; data[116] = signedUp[116];
        await surfnet.rpc('surfnet_setAccount', [key.toBase58(), { lamports, data: data.toString('hex'), owner: PHOENIX.toBase58(), executable: false, rentEpoch: 0 }]);
    };
    const findings: Record<string, unknown> = {};
    let n = 0;
    const now = async () => Number((await provider.connection.getBlockTime(await provider.connection.getSlot('processed'))) ?? Math.floor(Date.now() / 1000));

    const write = async (collection: string, path: string, doc: Record<string, unknown>, signer: Keypair = owner) => {
        n += 1;
        const operations = Object.entries(doc).map(([key, value]) => ({ key, value: encodeValue(fieldType(collection, key), value), operation: 0 }));
        return sendSetDocuments(provider, program, APP, [{ path, operations }], [], signer, { nonce: n, frozenClock: true });
    };
    const outcome = (result: any) => ({ ok: result.ok, error: result.error?.slice(0, 400) ?? null, computeUnits: result.computeUnits,
        ...(result.ok ? {} : { logs: (result.logs ?? []).filter((line: string) => /Program log|failed/.test(line)).slice(-8) }) });
    const stopState = async () => {
        const info = await provider.connection.getAccountInfo(stopAccount, 'processed');
        return info ? { lamports: info.lamports, ...decodeStops(info.data) } : null;
    };
    const balance = () => provider.connection.getBalance(owner.publicKey, 'processed');
    const perps = async (doc: Record<string, unknown>, acct = SEAT, signer: Keypair = owner) => write('perps/$acct/p/$n', `perps/${acct}/p/${n}`, { market: SOL_MARKET, at: await now(), ...doc }, signer);
    const stops = async (doc: Record<string, unknown>, acct = SEAT, signer: Keypair = owner) => write('stops/$acct/s/$n', `stops/${acct}/s/${n}`, { market: SOL_MARKET, at: await now(), ...doc }, signer);
    const big = (value: unknown) => JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));

    // Phoenix's keeper, played by the throwaway key on the fork: simulate the execute, then send it.
    const keeper = async (lessThan: boolean) => {
        const exchange = (await phoenixExchangeAccountsProvider()).slots.map((slot: any) => slot.address);
        const keys = [
            [PHOENIX, false], [new PublicKey('GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS'), false], [owner.publicKey, true],
            [KEEPER_PERMISSION, true], [trader, true], ...exchange.map((key: PublicKey) => [key, true]),
            [new PublicKey(SOL_MARKET), true], [SPLINE, true], [GLOBAL_CONFIG, true], [owner.publicKey, true], [stopAccount, true],
        ] as Array<[PublicKey, boolean]>;
        const build = async () => {
            n += 1;
            const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 + n }), new TransactionInstruction({
                programId: PHOENIX, keys: keys.map(([pubkey, isWritable], index) => ({ pubkey, isWritable, isSigner: index === 2 })),
                data: Buffer.from([0x26, 0x7a, 0x5a, 0x5a, 0xb6, 0xf1, 0x07, 0x04, lessThan ? 1 : 0]),
            }));
            tx.feePayer = owner.publicKey;
            tx.recentBlockhash = (await provider.connection.getLatestBlockhash('processed')).blockhash;
            tx.sign(owner);
            return tx;
        };
        const permission = (await provider.connection.getAccountInfo(KEEPER_PERMISSION, 'processed'))!;
        const data = Buffer.from(permission.data);
        owner.publicKey.toBuffer().copy(data, 40);
        await surfnet.rpc('surfnet_setAccount', [KEEPER_PERMISSION.toBase58(), { lamports: permission.lamports, data: data.toString('hex'), owner: PHOENIX.toBase58(), executable: false, rentEpoch: 0 }]);
        // Asked over raw RPC: with the clock stopped, web3.js waits for a new blockhash that never comes.
        const sim = (await (provider.connection as any)._rpcRequest('simulateTransaction', [(await build()).serialize().toString('base64'), { encoding: 'base64', commitment: 'processed' }])).result.value;
        if (!sim.err) await provider.connection.sendRawTransaction((await build()).serialize(), { skipPreflight: true });
        return { fired: !sim.err, err: sim.err, logs: (sim.logs ?? []).filter((line: string) => /Program log|failed/.test(line)).slice(-4) };
    };

    before(async () => {
        await surfnet.start();
        await createApp(APP, owner.publicKey.toBase58()).catch(async (error: unknown) => {
            for (let tries = 0; tries < 40; tries += 1) {
                if (await program.account.boundedApp.fetchNullable(deriveAppPda(APP, program.programId), 'processed').catch(() => null)) return;
                await new Promise(resolve => setTimeout(resolve, 500));
            }
            throw error;
        });
        const upload = await updateLocalPolicy(APP, {}, policy);
        expect(upload.success, JSON.stringify(upload)).to.equal(true);
        surfnet.enableDatasourceAccounts();
        const exchange = (await phoenixExchangeAccountsProvider()).slots.map((slot: any) => slot.address as PublicKey);
        for (const key of [GLOBAL_CONFIG, ...exchange, new PublicKey(SOL_MARKET), SPLINE, escrowTrader]) await provider.connection.getAccountInfo(key, 'processed');
        await surfnet.freeze();
        stopAccount = (await phoenixStopLossAccountProvider({ args: { market: SOL_MARKET }, resolvedAccounts: [{ slotId: 'trader', key: trader.toBase58() }] })).slots[0].address;
        findings.accounts = { engine: owner.publicKey.toBase58(), seat: seat.toBase58(), house: house.toBase58(), trader: trader.toBase58(), stopAccount: stopAccount.toBase58() };
    });
    after(async () => {
        writeFileSync(process.env.HM_FINDINGS!, JSON.stringify(big(findings), null, 2));
        await surfnet.stop();
    });

    it('takes a seat, funds it and signs it up on Phoenix (the sign-up is written on the fork)', async () => {
        const seated = await write('seats/$seatId', `seats/${SEAT}`, { botId: 'bot1', owner: owner.publicKey.toBase58(), stack: 100_000_000n, tier: 'standard', fee: 0n, at: await now() });
        expect(seated.ok, JSON.stringify(outcome(seated))).to.equal(true);
        await surfnet.fundToken(house, USDC_MINT, 500_000_000n);
        const funded = await write('funds/$seatId', `funds/${SEAT}`, { at: await now() });
        findings.funded = outcome(funded);
        expect(funded.ok, JSON.stringify(outcome(funded))).to.equal(true);
        // Fork only: Phoenix's sign-up (its own co-signed transaction on mainnet) is two bytes of the trader
        // account: the capability flags at 96 and the state at 116, copied from a signed-up trader.
        const fresh = (await provider.connection.getAccountInfo(trader, 'processed'))!;
        const theirs = (await provider.connection.getAccountInfo(escrowTrader, 'processed'))!;
        freshTrader = Buffer.from(fresh.data); freshLamports = fresh.lamports;
        await signUp(trader, Buffer.from(fresh.data), fresh.lamports, theirs.data);
        const margined = await write('margin/$acct/m/$n', `margin/${SEAT}/m/${n}`, { dir: 'in', amount: 60_000_000n, at: await now() });
        findings.margin = outcome(margined);
        expect(margined.ok, JSON.stringify(outcome(margined))).to.equal(true);
    });

    it('refuses an engine open with no stop, or with a stop that could never fill', async () => {
        const bare = await perps({ kind: 'long', lots: 1n });
        const wrongSide = await perps({ kind: 'long', lots: 1n, stop: 50n * DOLLAR, stopExec: 60n * DOLLAR });
        const shortWrong = await perps({ kind: 'short', lots: 1n, stop: 900n * DOLLAR, stopExec: 800n * DOLLAR });
        findings.refused = { bare: outcome(bare), wrongSide: outcome(wrongSide), shortWrong: outcome(shortWrong) };
        expect(bare.ok).to.equal(false); expect(wrongSide.ok).to.equal(false); expect(shortWrong.ok).to.equal(false);
        expect(await stopState()).to.equal(null);
    });

    it('opens a long with its stop and take profit in one write, adds to it with a new stop, moves each, and cancels both for the rent', async () => {
        const before = await balance();
        const opened = await perps({ kind: 'long', lots: 1n, stop: 50n * DOLLAR, stopExec: 45n * DOLLAR, take: 900n * DOLLAR, takeExec: 890n * DOLLAR });
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        const afterOpen = await stopState();
        const paid = before - await balance();
        // Adding to the position: the same write shape again, with the stop stepped up and no take profit.
        const added = await perps({ kind: 'long', lots: 2n, stop: 55n * DOLLAR, stopExec: 50n * DOLLAR });
        expect(added.ok, JSON.stringify(outcome(added))).to.equal(true);
        const afterAdd = await stopState();
        const movedTake = await stops({ kind: 'take', long: true, trigger: 800n * DOLLAR, exec: 790n * DOLLAR });
        const movedStop = await stops({ kind: 'stop', long: true, trigger: 60n * DOLLAR, exec: 55n * DOLLAR });
        expect(movedTake.ok, JSON.stringify(outcome(movedTake))).to.equal(true);
        expect(movedStop.ok, JSON.stringify(outcome(movedStop))).to.equal(true);
        const afterMove = await stopState();
        const badMove = await stops({ kind: 'stop', long: true, trigger: 60n * DOLLAR, exec: 65n * DOLLAR });
        const mid = await balance();
        const untake = await stops({ kind: 'untake', long: true });
        expect(untake.ok, JSON.stringify(outcome(untake))).to.equal(true);
        const afterUntake = await stopState();
        const unstop = await stops({ kind: 'unstop', long: true });
        expect(unstop.ok, JSON.stringify(outcome(unstop))).to.equal(true);
        const back = await balance() - mid;
        const closed = await perps({ kind: 'close', lots: 3n, side: 1n });
        findings.bracket = { opened: outcome(opened), paidLamports: paid, afterOpen, added: outcome(added), afterAdd, movedTake: outcome(movedTake), movedStop: outcome(movedStop), afterMove,
            badMove: outcome(badMove), untake: outcome(untake), afterUntake, unstop: outcome(unstop), lamportsBackOverTwoCancels: back, gone: (await stopState()) === null, closed: outcome(closed) };
        expect(afterOpen!.funder).to.equal(owner.publicKey.toBase58());
        expect(afterOpen!.lessThan.triggerPrice).to.equal(50n * DOLLAR);
        expect(afterOpen!.greaterThan.triggerPrice).to.equal(900n * DOLLAR);
        expect(afterAdd!.lessThan.triggerPrice).to.equal(55n * DOLLAR);
        expect(afterAdd!.greaterThan.triggerPrice).to.equal(900n * DOLLAR);
        expect(afterMove!.lessThan.triggerPrice).to.equal(60n * DOLLAR);
        expect(afterMove!.greaterThan.triggerPrice).to.equal(800n * DOLLAR);
        expect(badMove.ok).to.equal(false);
        expect(afterUntake!.greaterThan.flags & 1).to.equal(0);
        expect(afterUntake!.lessThan.flags & 1).to.equal(1);
        expect(await stopState()).to.equal(null);
        expect(closed.ok, JSON.stringify(outcome(closed))).to.equal(true);
    });

    it('a short with a stop: the keeper cannot fill it past its execution price and it stays, then fires once it can fill', async () => {
        // A short's stop below the price is triggered from the start. Buying back at $1 or less cannot fill.
        const opened = await perps({ kind: 'short', lots: 1n, stop: 1n * DOLLAR, stopExec: 1n * DOLLAR });
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        const exchange = (await phoenixExchangeAccountsProvider()).slots.map((slot: any) => slot.address);
        const keys = [
            [PHOENIX, false], [new PublicKey('GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS'), false], [owner.publicKey, true],
            [KEEPER_PERMISSION, true], [trader, true], ...exchange.map((key: PublicKey) => [key, true]),
            [new PublicKey(SOL_MARKET), true], [SPLINE, true], [GLOBAL_CONFIG, true], [owner.publicKey, true], [stopAccount, true],
        ] as Array<[PublicKey, boolean]>;
        const execute = async (lessThan: boolean) => {
            n += 1;
            const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 + n }), new TransactionInstruction({
                programId: PHOENIX, keys: keys.map(([pubkey, isWritable], index) => ({ pubkey, isWritable, isSigner: index === 2 })),
                data: Buffer.from([0x26, 0x7a, 0x5a, 0x5a, 0xb6, 0xf1, 0x07, 0x04, lessThan ? 1 : 0]),
            }));
            tx.feePayer = owner.publicKey;
            tx.recentBlockhash = (await provider.connection.getLatestBlockhash('processed')).blockhash;
            tx.sign(owner);
            return tx;
        };
        const logs = (value: any) => ({ err: value.err, logs: (value.logs ?? []).filter((line: string) => /Program log|failed/.test(line)).slice(-8) });
        const permission = (await provider.connection.getAccountInfo(KEEPER_PERMISSION, 'processed'))!;
        const data = Buffer.from(permission.data);
        owner.publicKey.toBuffer().copy(data, 40);
        await surfnet.rpc('surfnet_setAccount', [KEEPER_PERMISSION.toBase58(), { lamports: permission.lamports, data: data.toString('hex'), owner: PHOENIX.toBase58(), executable: false, rentEpoch: 0 }]);
        const stuckSim = (await provider.connection.simulateTransaction(await execute(false))).value;
        await provider.connection.sendRawTransaction((await execute(false)).serialize(), { skipPreflight: true });
        const afterStuck = await stopState();
        const stillShort = await stops({ kind: 'stop', long: false, trigger: 1n * DOLLAR, exec: 1_000_000n * DOLLAR });
        expect(stillShort.ok, JSON.stringify(outcome(stillShort))).to.equal(true);
        const fireSim = (await provider.connection.simulateTransaction(await execute(false))).value;
        const before = await balance();
        await provider.connection.sendRawTransaction((await execute(false)).serialize(), { skipPreflight: true });
        const funderReceived = await balance() - before;
        const afterFire = await stopState();
        const noPosition = await stops({ kind: 'stop', long: false, trigger: 1n * DOLLAR, exec: 1_000_000n * DOLLAR });
        findings.keeper = { opened: outcome(opened), stuck: logs(stuckSim), afterStuck, replaced: outcome(stillShort), fire: logs(fireSim), funderReceived, afterFire, placeAfterFire: outcome(noPosition) };
        expect(stuckSim.err, 'a stop that cannot fill').to.not.equal(null);
        expect(afterStuck!.greaterThan.flags & 1).to.equal(1);
        expect(fireSim.err, JSON.stringify(logs(fireSim))).to.equal(null);
        expect(noPosition.ok, 'the position is gone').to.equal(false);
    });

    it('a take profit that was not re-placed still fires after an add, and after a partial close; the stop left behind cancels for the rent', async () => {
        // The take profit below the price is triggered from the start; the stop is far away.
        const opened = await perps({ kind: 'long', lots: 1n, stop: 50n * DOLLAR, stopExec: 45n * DOLLAR, take: 1n * DOLLAR, takeExec: 90n });
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        const atOpen = await stopState();
        const added = await perps({ kind: 'long', lots: 1n, stop: 55n * DOLLAR, stopExec: 50n * DOLLAR });
        expect(added.ok, JSON.stringify(outcome(added))).to.equal(true);
        const afterAdd = await stopState();
        const firedAfterAdd = await keeper(false);
        const afterFire = await stopState();
        const positionGone = await stops({ kind: 'take', long: true, trigger: 900n * DOLLAR, exec: 890n * DOLLAR });
        const before = await balance();
        const unstop = await stops({ kind: 'unstop', long: true });
        const rentBack = await balance() - before;
        const goneAfterUnstop = (await stopState()) === null;

        const reopened = await perps({ kind: 'long', lots: 2n, stop: 50n * DOLLAR, stopExec: 45n * DOLLAR, take: 1n * DOLLAR, takeExec: 90n });
        expect(reopened.ok, JSON.stringify(outcome(reopened))).to.equal(true);
        const partial = await perps({ kind: 'close', lots: 1n, side: 1n });
        expect(partial.ok, JSON.stringify(outcome(partial))).to.equal(true);
        const afterPartial = await stopState();
        const firedAfterPartial = await keeper(false);
        const leftover = await stopState();
        const cleanup = await stops({ kind: 'unstop', long: true });
        findings.survival = { atOpen, afterAdd, firedAfterAdd, afterFire, placeAfterFire: outcome(positionGone), unstopWithNoPosition: outcome(unstop), rentBack, goneAfterUnstop,
            afterPartial, firedAfterPartial, leftover, cleanup: outcome(cleanup), goneAtEnd: (await stopState()) === null };
        expect(firedAfterAdd.fired, JSON.stringify(firedAfterAdd)).to.equal(true);
        expect(positionGone.ok, 'the take profit closed the whole position').to.equal(false);
        expect(unstop.ok, JSON.stringify(outcome(unstop))).to.equal(true);
        expect(goneAfterUnstop).to.equal(true);
        expect(firedAfterPartial.fired, JSON.stringify(firedAfterPartial)).to.equal(true);
        expect(cleanup.ok, JSON.stringify(outcome(cleanup))).to.equal(true);
    });

    it('a short opens with its stop and take profit in one write, and both cancel after the position is closed', async () => {
        const opened = await perps({ kind: 'short', lots: 1n, stop: 900n * DOLLAR, stopExec: 910n * DOLLAR, take: 5n * DOLLAR, takeExec: 6n * DOLLAR });
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        const set = await stopState();
        const closed = await perps({ kind: 'close', lots: 1n, side: 0n });
        expect(closed.ok, JSON.stringify(outcome(closed))).to.equal(true);
        const before = await balance();
        const untake = await stops({ kind: 'untake', long: false });
        const unstop = await stops({ kind: 'unstop', long: false });
        const rentBack = await balance() - before;
        findings.shortBracket = { opened: outcome(opened), set, closed: outcome(closed), untake: outcome(untake), unstop: outcome(unstop), rentBack, gone: (await stopState()) === null };
        expect(set!.greaterThan.triggerPrice).to.equal(900n * DOLLAR);
        expect(set!.lessThan.triggerPrice).to.equal(5n * DOLLAR);
        expect(untake.ok, JSON.stringify(outcome(untake))).to.equal(true);
        expect(unstop.ok, JSON.stringify(outcome(unstop))).to.equal(true);
        expect(await stopState()).to.equal(null);
    });

    it('prices are 100 ticks per dollar on SOL: a stop 20% under the price does not fire, one 20% over it does', async () => {
        const price = BigInt(Math.round(Number(process.env.SOL_PRICE)));
        const under = price * 80n, over = price * 120n;
        const opened = await perps({ kind: 'long', lots: 1n, stop: under, stopExec: 1n });
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        const quiet = await keeper(true);
        const moved = await stops({ kind: 'stop', long: true, trigger: over, exec: 1n });
        expect(moved.ok, JSON.stringify(outcome(moved))).to.equal(true);
        const fires = await keeper(true);
        findings.tickScale = { solPriceUsd: price, under, over, quiet, fires };
        expect(quiet.fired, JSON.stringify(quiet)).to.equal(false);
        expect(fires.fired, JSON.stringify(fires)).to.equal(true);
    });

    it('an account that holds its own key still opens with no stop', async () => {
        const ai = Keypair.generate();
        const aiTrader = traderOf(ai.publicKey);
        await surfnet.transfer(owner, ai.publicKey, 2_000_000_000);
        await surfnet.fundToken(ai.publicKey, USDC_MINT, 100_000_000n);
        // Fork only: a signed-up Phoenix trader for this wallet, made from the seat's new trader account with the names swapped.
        const swap = (data: Buffer, from: PublicKey, to: PublicKey) => { for (let at = data.indexOf(from.toBuffer()); at >= 0; at = data.indexOf(from.toBuffer(), at + 32)) to.toBuffer().copy(data, at); };
        const made = Buffer.from(freshTrader);
        swap(made, seat, ai.publicKey); swap(made, trader, aiTrader);
        await signUp(aiTrader, made, freshLamports, (await provider.connection.getAccountInfo(escrowTrader, 'processed'))!.data);
        const acct = ai.publicKey.toBase58();
        const margined = await write('margin/$acct/m/$n', `margin/${acct}/m/${n}`, { dir: 'in', amount: 60_000_000n, at: await now() }, ai);
        const opened = await perps({ kind: 'long', lots: 1n }, acct, ai);
        const byEngine = await perps({ kind: 'long', lots: 1n, stop: 50n * DOLLAR, stopExec: 45n * DOLLAR }, acct);
        const withStop = await perps({ kind: 'long', lots: 1n, stop: 50n * DOLLAR, stopExec: 45n * DOLLAR }, acct, ai);
        findings.ownKey = { margined: outcome(margined), opened: outcome(opened), engineOnAnUnfundedAccount: outcome(byEngine), ownKeyWithStop: outcome(withStop) };
        expect(margined.ok, JSON.stringify(outcome(margined))).to.equal(true);
        expect(opened.ok, JSON.stringify(outcome(opened))).to.equal(true);
        expect(byEngine.ok).to.equal(false);
    });
});
