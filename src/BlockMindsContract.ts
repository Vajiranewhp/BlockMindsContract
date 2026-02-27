import {
    Blockchain,
    BytesWriter,
    Calldata,
    OP_NET,
    Revert,
    StoredString,
    StoredU256,
} from '@btc-vision/btc-runtime/runtime';
import { u256 } from '@btc-vision/as-bignum/assembly';
import { ArticlePostedEvent } from './events/ArticlePostedEvent';

/**
 * BlockMindsContract — on-chain article registry.
 *
 * Storage layout
 * ─────────────────────────────────────────────────────────────────────
 * _cntPtr        : StoredU256(ptr, zero32)           → total article count
 * _titlePtr      : StoredString(ptr, articleIndex)   → title per article
 * _contentPtr    : StoredString(ptr, articleIndex)   → content per article
 * _authorPtr     : StoredString(ptr, articleIndex)   → author name per article
 * _walletPtr     : StoredString(ptr, articleIndex)   → poster wallet hex
 * _tsPtr         : StoredU256(ptr, indexBytes)       → timestamp (u64 in u256)
 * ─────────────────────────────────────────────────────────────────────
 */

const MAX_ARTICLES: u32   = 10000;
const MAX_TITLE_LEN: u32  = 200;   // bytes
const MAX_CONTENT_LEN: u32 = 640;  // bytes
const MAX_AUTHOR_LEN: u32  = 80;   // bytes

// 32-byte all-zero sub-pointer used for the singleton count slot
function _zero32(): Uint8Array {
    return new Uint8Array(32);
}

// Encode article index as a unique 32-byte sub-pointer for StoredU256
function _idxBytes(index: u32): Uint8Array {
    const sub = new Uint8Array(32);
    sub[31] = u8(index & 0xff);
    sub[30] = u8((index >> 8) & 0xff);
    sub[29] = u8((index >> 16) & 0xff);
    sub[28] = u8((index >> 24) & 0xff);
    return sub;
}

@final
export class BlockMindsContract extends OP_NET {
    // ── Storage pointers (auto-allocated at construction) ────────────
    private readonly _cntPtr: u16     = Blockchain.nextPointer;
    private readonly _titlePtr: u16   = Blockchain.nextPointer;
    private readonly _contentPtr: u16 = Blockchain.nextPointer;
    private readonly _authorPtr: u16  = Blockchain.nextPointer;
    private readonly _walletPtr: u16  = Blockchain.nextPointer;
    private readonly _tsPtr: u16      = Blockchain.nextPointer;

    // Singleton count slot
    private readonly _count: StoredU256 = new StoredU256(this._cntPtr, _zero32());

    // ── postArticle ──────────────────────────────────────────────────
    /**
     * Publish a new article on-chain.
     *
     * Calldata is a single `bytes` param with the layout:
     *   [titleLen: u32][title UTF-8]
     *   [contentLen: u32][content UTF-8]
     *   [authorLen: u32][author UTF-8]   (0-length → 'Anonymous')
     *
     * Returns the new article index (u32, 4 bytes).
     */
    @method({ name: 'data', type: 'Uint8Array' })
    @returns({ name: 'articleIndex', type: 'u32' })
    @emit('ArticlePosted')
    public postArticle(calldata: Calldata): BytesWriter {
        const count: u32 = u32(this._count.value.lo1);
        if (count >= MAX_ARTICLES) {
            throw new Revert('BlockMinds: article limit reached');
        }

        // ── Read length-prefixed fields from calldata ─────────────────
        const titleLen: u32 = calldata.readU32();
        if (titleLen === 0 || titleLen > MAX_TITLE_LEN) {
            throw new Revert('BlockMinds: bad title length');
        }
        const titleBytes: Uint8Array = calldata.readBytes(titleLen);

        const contentLen: u32 = calldata.readU32();
        if (contentLen === 0 || contentLen > MAX_CONTENT_LEN) {
            throw new Revert('BlockMinds: bad content length');
        }
        const contentBytes: Uint8Array = calldata.readBytes(contentLen);

        const authorLen: u32 = calldata.readU32();
        if (authorLen > MAX_AUTHOR_LEN) {
            throw new Revert('BlockMinds: bad author length');
        }

        // ── Decode to strings ─────────────────────────────────────────
        const title: string   = String.UTF8.decode(titleBytes.buffer);
        const content: string = String.UTF8.decode(contentBytes.buffer);
        const author: string  = authorLen > 0
            ? String.UTF8.decode(calldata.readBytes(authorLen).buffer)
            : 'Anonymous';

        const walletHex: string = Blockchain.tx.sender.toHex();
        const timestamp: u64    = Blockchain.block.medianTimestamp;

        // ── Persist ───────────────────────────────────────────────────
        this._titleStore(count).value   = title;
        this._contentStore(count).value = content;
        this._authorStore(count).value  = author;
        this._walletStore(count).value  = walletHex;
        this._tsStore(count).set(u256.fromU64(timestamp));

        // Increment count
        this._count.set(u256.fromU32(count + 1));

        // ── Emit event ────────────────────────────────────────────────
        this.emitEvent(new ArticlePostedEvent(count, title, author, walletHex, timestamp));

        // ── Return new index ──────────────────────────────────────────
        const out = new BytesWriter(4);
        out.writeU32(count);
        return out;
    }

    // ── getArticleCount ──────────────────────────────────────────────
    /**
     * Returns total article count as u32 (4 bytes).
     * Pass dummy=0 when calling from the frontend.
     */
    @method({ name: 'dummy', type: 'u8' })
    @returns({ name: 'count', type: 'u32' })
    @constant
    public getArticleCount(_calldata: Calldata): BytesWriter {
        const count: u32 = u32(this._count.value.lo1);
        const out = new BytesWriter(4);
        out.writeU32(count);
        return out;
    }

    // ── getArticle ───────────────────────────────────────────────────
    /**
     * Fetch a single article by index.
     * Returns packed bytes:
     *   [titleLen: u32][title UTF-8]
     *   [contentLen: u32][content UTF-8]
     *   [authorLen: u32][author UTF-8]
     *   [walletLen: u32][wallet UTF-8]
     *   [timestamp: u64]
     */
    @method({ name: 'index', type: 'u32' })
    @constant
    public getArticle(calldata: Calldata): BytesWriter {
        const index: u32 = calldata.readU32();
        const count: u32 = u32(this._count.value.lo1);
        if (index >= count) {
            throw new Revert('BlockMinds: index out of range');
        }

        const title: string   = this._titleStore(index).value;
        const content: string = this._contentStore(index).value;
        const author: string  = this._authorStore(index).value;
        const wallet: string  = this._walletStore(index).value;
        const ts: u64         = this._tsStore(index).value.lo1;

        const titleEnc:   ArrayBuffer = String.UTF8.encode(title);
        const contentEnc: ArrayBuffer = String.UTF8.encode(content);
        const authorEnc:  ArrayBuffer = String.UTF8.encode(author);
        const walletEnc:  ArrayBuffer = String.UTF8.encode(wallet);

        const size: i32 =
            4 + titleEnc.byteLength +
            4 + contentEnc.byteLength +
            4 + authorEnc.byteLength +
            4 + walletEnc.byteLength +
            8;

        const out = new BytesWriter(size);
        out.writeU32(u32(titleEnc.byteLength));
        out.writeBytes(Uint8Array.wrap(titleEnc));
        out.writeU32(u32(contentEnc.byteLength));
        out.writeBytes(Uint8Array.wrap(contentEnc));
        out.writeU32(u32(authorEnc.byteLength));
        out.writeBytes(Uint8Array.wrap(authorEnc));
        out.writeU32(u32(walletEnc.byteLength));
        out.writeBytes(Uint8Array.wrap(walletEnc));
        out.writeU64(ts);
        return out;
    }

    // ── Storage helpers ──────────────────────────────────────────────

    private _titleStore(index: u32): StoredString {
        return new StoredString(this._titlePtr, u64(index));
    }

    private _contentStore(index: u32): StoredString {
        return new StoredString(this._contentPtr, u64(index));
    }

    private _authorStore(index: u32): StoredString {
        return new StoredString(this._authorPtr, u64(index));
    }

    private _walletStore(index: u32): StoredString {
        return new StoredString(this._walletPtr, u64(index));
    }

    private _tsStore(index: u32): StoredU256 {
        return new StoredU256(this._tsPtr, _idxBytes(index));
    }
}
