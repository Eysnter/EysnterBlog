export interface PrismToken { type:string; alias?:string|string[]; content:string|PrismToken|(string|PrismToken)[] }
declare const Prism:{languages:Record<string,unknown>;tokenize(source:string,grammar:unknown):(string|PrismToken)[]};
export default Prism;
