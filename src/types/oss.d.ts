declare module "bwip-js" {
  const bwipjs: {
    toSVG(options: Record<string, unknown>): string;
  };
  export default bwipjs;
}

declare module "node-x12" {
  export interface X12Segment {
    tag: string;
    elements: Array<{ value: string }>;
  }
  export interface X12Transaction {
    segments: X12Segment[];
  }
  export interface X12FunctionalGroup {
    transactions: X12Transaction[];
  }
  export interface X12Interchange {
    functionalGroups: X12FunctionalGroup[];
  }
  export class X12Parser {
    constructor(strict?: boolean);
    parse(edi: string): X12Interchange;
  }
  export interface JSEDINotation {
    header: string[];
    options?: Record<string, unknown>;
    functionalGroups: Array<{
      header: string[];
      transactions: Array<{
        header: string[];
        segments: Array<{ tag: string; elements: string[] }>;
      }>;
    }>;
  }
  export class X12Generator {
    constructor(jsedi: JSEDINotation);
    toString(): string;
  }
}
