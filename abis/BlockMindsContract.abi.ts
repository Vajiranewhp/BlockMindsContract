import { ABIDataTypes, BitcoinAbiTypes, OP_NET_ABI } from 'opnet';

export const BlockMindsContractEvents = [];

export const BlockMindsContractAbi = [
    {
        name: 'postArticle',
        inputs: [{ name: 'data', type: ABIDataTypes.BYTES }],
        outputs: [{ name: 'articleIndex', type: ABIDataTypes.UINT32 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getArticleCount',
        inputs: [{ name: 'dummy', type: ABIDataTypes.UINT8 }],
        outputs: [{ name: 'count', type: ABIDataTypes.UINT32 }],
        type: BitcoinAbiTypes.Function,
    },
    {
        name: 'getArticle',
        inputs: [{ name: 'index', type: ABIDataTypes.UINT32 }],
        outputs: [],
        type: BitcoinAbiTypes.Function,
    },
    ...BlockMindsContractEvents,
    ...OP_NET_ABI,
];

export default BlockMindsContractAbi;
