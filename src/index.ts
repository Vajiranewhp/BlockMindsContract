import { Blockchain } from '@btc-vision/btc-runtime/runtime';
import { BlockMindsContract } from './BlockMindsContract';

// Factory function — called by the OPNet runtime for every transaction
Blockchain.contract = (): BlockMindsContract => {
    return new BlockMindsContract();
};

// Required runtime exports
export * from '@btc-vision/btc-runtime/runtime/exports';

// Required abort handler
export function abort(
    _message: string,
    _fileName: string,
    _line: u32,
    _column: u32,
): void {
    unreachable();
}
