import { BytesWriter, NetEvent } from '@btc-vision/btc-runtime/runtime';

/**
 * Emitted on every postArticle() call.
 * Indexers and the frontend can read this event from the transaction receipt.
 */
@final
export class ArticlePostedEvent extends NetEvent {
    public static readonly TYPE: string = 'ArticlePosted';

    public constructor(
        articleIndex: u32,
        title: string,
        author: string,
        walletHex: string,
        timestamp: u64,
    ) {
        const titleBytes:  ArrayBuffer = String.UTF8.encode(title);
        const authorBytes: ArrayBuffer = String.UTF8.encode(author);
        const walletBytes: ArrayBuffer = String.UTF8.encode(walletHex);

        const size: i32 =
            4 +                         // articleIndex (u32)
            4 + titleBytes.byteLength + // title length-prefix + bytes
            4 + authorBytes.byteLength +// author length-prefix + bytes
            4 + walletBytes.byteLength +// wallet length-prefix + bytes
            8;                          // timestamp (u64)

        const writer = new BytesWriter(size);
        writer.writeU32(articleIndex);

        writer.writeU32(u32(titleBytes.byteLength));
        writer.writeBytes(Uint8Array.wrap(titleBytes));

        writer.writeU32(u32(authorBytes.byteLength));
        writer.writeBytes(Uint8Array.wrap(authorBytes));

        writer.writeU32(u32(walletBytes.byteLength));
        writer.writeBytes(Uint8Array.wrap(walletBytes));

        writer.writeU64(timestamp);

        super(ArticlePostedEvent.TYPE, writer);
    }
}
