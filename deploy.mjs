/**
 * BlockMinds Contract — OPNet Testnet Deployment Script
 *
 * Usage:
 *   MNEMONIC="your 24 words here" node deploy.mjs
 *
 * Requirements:
 *   - A funded OPNet testnet wallet (get testnet BTC from a signet faucet)
 *   - The compiled WASM at build/BlockMindsContract.wasm
 */

import { readFileSync } from 'fs';
import { JSONRpcProvider } from 'opnet';
import { Mnemonic, TransactionFactory } from '@btc-vision/transaction';
import { networks } from '@btc-vision/bitcoin';

// ── Config ────────────────────────────────────────────────────────────────────
const TESTNET_URL  = 'https://testnet.opnet.org';
const NETWORK      = networks.opnetTestnet;
const WASM_PATH    = './build/BlockMindsContract.wasm';
const FEE_RATE     = 10;        // sat/vB — bump if tx is slow
const PRIORITY_FEE = 10_000n;   // OPNet priority satoshis
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
    // 1. Mnemonic from env
    const phrase = process.env.MNEMONIC;
    if (!phrase) {
        console.error('Set MNEMONIC env var before running.\n');
        console.error('  MNEMONIC="word1 word2 ... word24" node deploy.mjs\n');
        process.exit(1);
    }

    // 2. Derive wallet
    console.log('Deriving wallet…');
    const mnemonic = new Mnemonic(phrase, '', NETWORK);
    const wallet   = mnemonic.derive(0);
    console.log('  P2TR address :', wallet.p2tr);
    console.log('  P2WPKH       :', wallet.p2wpkh);

    // 3. Provider
    console.log('\nConnecting to', TESTNET_URL, '…');
    const provider = new JSONRpcProvider({ url: TESTNET_URL, network: NETWORK });

    // 4. Gas parameters
    const gasParams = await provider.gasParameters();
    const gasSatFee = gasParams.baseGas / gasParams.gasPerSat;
    console.log('  gas fee      :', gasSatFee.toString(), 'sat');
    console.log('  BTC fee rate :', gasParams.bitcoin.recommended.medium, 'sat/vB');

    // 5. Epoch challenge
    console.log('\nFetching epoch challenge…');
    const challenge = await provider.getChallenge();
    console.log('  epoch #      :', challenge.epochNumber.toString());

    // 6. UTXOs
    console.log('\nFetching UTXOs for', wallet.p2tr, '…');
    const utxos = await provider.utxoManager.getUTXOsForAmount({
        address:           wallet.p2tr,
        amount:            100_000_000n,   // request up to 1 BTC to be safe
        mergePendingUTXOs: true,
        filterSpentUTXOs:  true,
    });

    if (!utxos || utxos.length === 0) {
        console.error('\nNo UTXOs found. Fund your wallet with testnet BTC first:');
        console.error('  Address:', wallet.p2tr);
        console.error('  Signet faucet: https://signetfaucet.com');
        process.exit(1);
    }

    const totalSats = utxos.reduce((s, u) => s + u.value, 0n);
    console.log(`  Found ${utxos.length} UTXO(s), total ${totalSats} sat`);

    // 7. Read WASM
    console.log('\nReading', WASM_PATH, '…');
    const bytecode = new Uint8Array(readFileSync(WASM_PATH));
    console.log('  size         :', bytecode.byteLength, 'bytes');

    // 8. Build & sign deployment
    console.log('\nBuilding deployment transaction…');
    const factory = new TransactionFactory();

    const result = await factory.signDeployment({
        signer:      wallet.keypair,
        mldsaSigner: wallet.mldsaKeypair,
        network:     NETWORK,
        utxos:       utxos,
        from:        wallet.p2tr,
        feeRate:     FEE_RATE,
        priorityFee: PRIORITY_FEE,
        gasSatFee:   gasSatFee,
        bytecode:    bytecode,
        challenge:   challenge,
    });

    console.log('\n✓ Transactions built.');
    console.log('  Contract address :', result.contractAddress);
    console.log('  Contract pubkey  :', result.contractPubKey);

    // 9. Broadcast
    console.log('\nBroadcasting funding transaction…');
    const fundRes = await provider.sendRawTransaction(result.transaction[0], false);
    console.log('  success          :', fundRes?.success);
    console.log('  funding txid     :', fundRes?.result ?? fundRes?.error ?? 'unknown');

    console.log('Broadcasting deployment transaction…');
    const deployRes = await provider.sendRawTransaction(result.transaction[1], false);
    console.log('  success          :', deployRes?.success);
    console.log('  deploy txid      :', deployRes?.result ?? deployRes?.error ?? 'unknown');

    console.log('\n══════════════════════════════════════════════════');
    console.log('  CONTRACT ADDRESS:', result.contractAddress);
    console.log('══════════════════════════════════════════════════');
    console.log('\nPaste this address into index.html:');
    console.log(`  const BLOCKMINDS_CONTRACT = '${result.contractAddress}';`);

    await provider.close?.();
}

main().catch((err) => {
    console.error('\nDeployment failed:', err.message ?? err);
    process.exit(1);
});
