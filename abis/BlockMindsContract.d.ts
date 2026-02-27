import { Address, AddressMap, ExtendedAddressMap, SchnorrSignature } from '@btc-vision/transaction';
import { CallResult, OPNetEvent, IOP_NETContract } from 'opnet';

// ------------------------------------------------------------------
// Event Definitions
// ------------------------------------------------------------------

// ------------------------------------------------------------------
// Call Results
// ------------------------------------------------------------------

/**
 * @description Represents the result of the postArticle function call.
 */
export type PostArticle = CallResult<
    {
        articleIndex: number;
    },
    OPNetEvent<ArticlePostedEventEvent>[]
>;

/**
 * @description Represents the result of the getArticleCount function call.
 */
export type GetArticleCount = CallResult<
    {
        count: number;
    },
    OPNetEvent<never>[]
>;

/**
 * @description Represents the result of the getArticle function call.
 */
export type GetArticle = CallResult<{}, OPNetEvent<never>[]>;

// ------------------------------------------------------------------
// IBlockMindsContract
// ------------------------------------------------------------------
export interface IBlockMindsContract extends IOP_NETContract {
    postArticle(data: Uint8Array): Promise<PostArticle>;
    getArticleCount(dummy: number): Promise<GetArticleCount>;
    getArticle(index: number): Promise<GetArticle>;
}
