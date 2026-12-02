// Mano's Basic Computer: a two-pass assembler (lecture notes 4, slides 12-13) and the programs from the notes.
// The program list is shared: ArchLab (github.com/AmirrezaAminrad/computer-architecture) imports it for its
// behavioural Mano machine, so keep this file import-free and keep `expect` true on both machines.

const MRI: Record<string, number> = { AND: 0, ADD: 1, LDA: 2, STA: 3, BUN: 4, BSA: 5, ISZ: 6 };
const NON_MRI: Record<string, number> = {
  CLA: 0x7800, CLE: 0x7400, CMA: 0x7200, CME: 0x7100, CIR: 0x7080, CIL: 0x7040, INC: 0x7020,
  SPA: 0x7010, SNA: 0x7008, SZA: 0x7004, SZE: 0x7002, HLT: 0x7001,
  INP: 0xf800, OUT: 0xf400, SKI: 0xf200, SKO: 0xf100, ION: 0xf080, IOF: 0xf040,
};

export interface ManoProgram { mem: number[]; labels: Record<string, number>; start: number }

/** Syntax: `LABEL, OP OPERAND I / comment`. ORG and HEX take hex, DEC takes signed decimal. */
export function assembleMano(src: string): ManoProgram {
  const lines = src.split('\n').map((raw, i) => {
    const s = raw.split('/')[0].trim().toUpperCase();
    const m = s.match(/^([A-Z][A-Z0-9]*)\s*,\s*(.*)$/);
    return { n: i + 1, label: m ? m[1] : null, f: (m ? m[2] : s).split(/\s+/).filter(Boolean) };
  });
  const fail = (n: number, msg: string): never => { throw new Error(`line ${n}: ${msg}`); };
  const hex = (n: number, s?: string) => (s && /^[0-9A-F]+$/.test(s) ? parseInt(s, 16) : fail(n, `bad hex number "${s}"`));

  // pass 1: address-symbol table
  const labels: Record<string, number> = {};
  let lc = 0;
  for (const l of lines) {
    if (l.f[0] === 'END') break;
    if (l.f[0] === 'ORG') { lc = hex(l.n, l.f[1]); continue; }
    if (l.label) labels[l.label] = lc;
    if (l.f.length) lc++;
  }

  // pass 2: translate to binary
  const mem: number[] = [];
  let start = -1;
  lc = 0;
  for (const { n, f: [op, arg, ind] } of lines) {
    if (!op) continue;
    if (op === 'END') break;
    if (op === 'ORG') { lc = hex(n, arg); continue; }
    let w: number;
    if (op === 'HEX') w = hex(n, arg);
    else if (op === 'DEC') w = /^-?\d+$/.test(arg ?? '') ? parseInt(arg, 10) : fail(n, `bad decimal "${arg}"`);
    else if (op in MRI) {
      const a = arg === undefined ? fail(n, `${op} needs an address`) : arg in labels ? labels[arg] : hex(n, arg);
      if (ind !== undefined && ind !== 'I') fail(n, `expected I, got "${ind}"`);
      w = (ind ? 0x8000 : 0) | (MRI[op] << 12) | (a & 0xfff);
    } else if (op in NON_MRI) w = NON_MRI[op];
    else return fail(n, `unknown instruction "${op}"`);
    if (start < 0 && (op in MRI || op in NON_MRI)) start = lc;
    if (lc > 0xfff) fail(n, 'address beyond 4095');
    mem[lc++] = w & 0xffff;
  }
  // The circuit starts at PC = 0, so a program at ORG 100 gets a BUN to its first instruction.
  if (start > 0) {
    if (mem[0] !== undefined) throw new Error('location 0 is used but the program starts elsewhere');
    mem[0] = (MRI.BUN << 12) | start;
  }
  return { mem: Array.from({ length: mem.length }, (_, i) => mem[i] ?? 0), labels, start: Math.max(start, 0) };
}

export interface ManoExample {
  id: string; name: string; desc: string; src: string;
  /** symbols to show; the first is the circuit's M[watch] address */
  watch: string[];
  /** final memory value of each symbol after HLT */
  expect: Record<string, number>;
  /** circuit clock rate */
  freq?: number;
}

const data100 = Array.from({ length: 100 }, (_, i) => `      DEC ${i + 1}`).join('\n');
const block = Array.from({ length: 16 }, (_, i) => `      HEX A00${i.toString(16).toUpperCase()}`).join('\n');
const cir8 = Array.from({ length: 8 }, () => '      CIR').join('\n');

export const MANO_EXAMPLES: ManoExample[] = [
  {
    id: 'add', name: 'Add two numbers (83 + −23)', watch: ['C'], expect: { C: 0x003c },
    desc: 'LDA A, ADD B, STA C, HLT. Assembles to 2004 1005 3006 7001 0053 FFE9 0000 (the binary/hex listing). C ends as 003C = 60.',
    src: `      ORG 0     /Origin of program is location 0
      LDA A     /Load operand from location A
      ADD B     /Add operand from location B
      STA C     /Store sum in location C
      HLT       /Halt computer
A,    DEC 83    /Decimal operand
B,    DEC -23   /Decimal operand
C,    DEC 0     /Sum stored in location C
      END`,
  },
  {
    id: 'subtract', name: 'Subtract two numbers (MIN − SUB)', watch: ['DIF'], expect: { DIF: 0x006a },
    desc: 'DIF = MIN + SUB\' + 1 using CMA and INC: 83 − (−23) = 106 = 006A.',
    src: `      ORG 100   /Origin of program is location 100
      LDA SUB   /Load subtrahend to AC
      CMA       /Complement AC
      INC       /Increment AC
      ADD MIN   /Add minuend to AC
      STA DIF   /Store difference
      HLT       /Halt computer
MIN,  DEC 83    /Minuend
SUB,  DEC -23   /Subtrahend
DIF,  HEX 0     /Difference stored here
      END`,
  },
  {
    id: 'sum', name: 'Loop: sum of 100 numbers', watch: ['SUM', 'CTR', 'PTR'], expect: { SUM: 5050, CTR: 0, PTR: 0x1b4 }, freq: 50,
    desc: 'ADD PTR I walks a pointer over the 100 operands at 150h while ISZ CTR counts −100 up to 0. The slide leaves the operands open; here they are 1 … 100, so SUM = 5050 = 13BA. Takes ~2500 clocks.',
    src: `      ORG 100   /Origin of program is HEX 100
      LDA ADS   /Load first address of operands
      STA PTR   /Store in pointer
      LDA NBR   /Load -100
      STA CTR   /Store in counter
      CLA       /Clear AC
LOP,  ADD PTR I /Add an operand to AC
      ISZ PTR   /Increment pointer
      ISZ CTR   /Increment counter
      BUN LOP   /Repeat loop again
      STA SUM   /Store sum
      HLT       /Halt
ADS,  HEX 150   /First address of operands
PTR,  HEX 0     /Reserved for a pointer
NBR,  DEC -100  /Initial value for a counter
CTR,  HEX 0     /Reserved for a counter
SUM,  HEX 0     /Sum is stored here
      ORG 150   /Origin of operands is HEX 150
${data100}
      END`,
  },
  {
    id: 'mul', name: 'Multiply two numbers (shift and add)', watch: ['P', 'X', 'Y', 'CTR'], expect: { P: 0x00a5, CTR: 0 }, freq: 50,
    desc: 'The flowchart program: test each multiplier bit with CIR/SZE, add the shifted multiplicand into P, 8 passes (CTR = −8). X = 000F, Y = 000B → P = 00A5.',
    src: `      ORG 100
LOP,  CLE       /Clear E
      LDA Y     /Load multiplier
      CIR       /Transfer multiplier bit to E
      STA Y     /Store shifted multiplier
      SZE       /Check if bit is zero
      BUN ONE   /Bit is one; goto ONE
      BUN ZRO   /Bit is zero; goto ZRO
ONE,  LDA X     /Load multiplicand
      ADD P     /Add to partial product
      STA P     /Store partial product
      CLE       /Clear E
ZRO,  LDA X     /Load multiplicand
      CIL       /Shift left
      STA X     /Store shifted multiplicand
      ISZ CTR   /Increment counter
      BUN LOP   /Counter not zero; repeat loop
      HLT       /Counter is zero; halt
CTR,  DEC -8    /This location serves as a counter
X,    HEX 000F  /Multiplicand stored here
Y,    HEX 000B  /Multiplier stored here
P,    HEX 0     /Product formed here
      END`,
  },
  {
    id: 'mulrep', name: 'Example 1: multiply by repeated addition', watch: ['RES'], expect: { RES: 15 },
    desc: 'The handwritten solution: CTR = −B, then add A to AC until ISZ CTR reaches 0. The slide leaves A and B blank; here A = 5, B = 3 → RES = 000F.',
    src: `      ORG 100
      LDA B
      CMA
      INC       /AC = -B
      STA CTR
      SZA       /B = 0: skip straight to the halt
      BUN ST
      BUN STP
ST,   CLA
LOOP, ADD A
      ISZ CTR
      BUN LOOP
      STA RES
STP,  HLT
A,    DEC 5
B,    DEC 3
CTR,  HEX 0
RES,  HEX 0
      END`,
  },
  {
    id: 'dadd', name: 'Double-precision add (32-bit)', watch: ['CL', 'CH'], expect: { CL: 0x1000, CH: 0x0004 },
    desc: 'Low words first; the carry left in E is brought into AC with CLA + CIL before adding the high words. Operands are blank on the slide; here A = 0001F00F, B = 00021FF1 → C = 00041000 (CL = 1000, CH = 0004 in AC).',
    src: `      LDA AL    /Load A low
      ADD BL    /Add B low, carry in E
      STA CL    /Store in C low
      CLA       /Clear AC
      CIL       /Circulate to bring carry into AC(16)
      ADD AH    /Add A high and carry
      ADD BH    /Add B high
      STA CH    /Store in C high
      HLT
AL,   HEX F00F  /Location of operands
AH,   HEX 0001
BL,   HEX 1FF1
BH,   HEX 0002
CL,   HEX 0
CH,   HEX 0
      END`,
  },
  {
    id: 'or', name: 'OR using AND and complement', watch: ['C', 'TMP'], expect: { C: 0x5fff },
    desc: 'x + y = (x\'y\')\' with LDA/CMA/AND. The slide stops with A OR B in AC; STA C and HLT are added, and A = 5A0F, B = 0FF0 are example values → C = 5FFF.',
    src: `      ORG 100
      LDA A     /Load 1st operand
      CMA       /Complement to get A'
      STA TMP   /Store in a temporary location
      LDA B     /Load 2nd operand B
      CMA       /Complement to get B'
      AND TMP   /AND with A' to get A' AND B'
      CMA       /Complement again to get A OR B
      STA C     /(added) store the result
      HLT       /(added)
A,    HEX 5A0F
B,    HEX 0FF0
TMP,  HEX 0
C,    HEX 0
      END`,
  },
  {
    id: 'xor', name: 'Example 1: XOR of two operands', watch: ['C'], expect: { C: 0x0ff0 },
    desc: 'A ⊕ B = A\'B + AB\' = ((A\'B)\'(AB\')\')\'. STA C and HLT are added; A = 0F0F, B = 00FF → C = 0FF0.',
    src: `      LDA A
      CMA
      AND B     /A'B
      CMA       /(A'B)'
      STA TMP
      LDA B
      CMA
      AND A     /AB'
      CMA       /(AB')'
      AND TMP
      CMA       /A'B + AB'
      STA C     /(added)
      HLT       /(added)
A,    HEX 0F0F
B,    HEX 00FF
TMP,  HEX 0
C,    HEX 0
      END`,
  },
  {
    id: 'shift', name: 'Logical and arithmetic shifts', watch: ['LSR', 'LSL', 'ASR'], expect: { LSR: 0x005b, LSL: 0x016c, ASR: 0xffc8 },
    desc: 'Logical right/left: CLE then CIR/CIL. Arithmetic right: CLE, SPA, CME, CIR copies the sign into E. X = 00B6 → LSR = 005B, LSL = 016C; Y = FF90 (−112) → ASR = FFC8 (−56). Change the watch address to see each result.',
    src: `      LDA X
      CLE       /logical shift right
      CIR
      STA LSR
      LDA X
      CLE       /logical shift left
      CIL
      STA LSL
      LDA Y
      CLE       /Clear E to 0
      SPA       /Skip if AC is positive, E remains 0
      CME       /AC is negative, set E to 1
      CIR       /Circulate E and AC
      STA ASR
      HLT
X,    HEX 00B6
Y,    HEX FF90
LSR,  HEX 0
LSL,  HEX 0
ASR,  HEX 0
      END`,
  },
  {
    id: 'sub', name: 'Subroutine SH4 (shift left 4 times)', watch: ['X', 'Y', 'SH4'], expect: { X: 0x2340, Y: 0x3210 },
    desc: 'BSA SH4 stores the return address in SH4 (109h); BUN SH4 I returns. X = 1234 → 2340, Y = 4321 → 3210.',
    src: `      ORG 100   /Main program
      LDA X     /Load X
      BSA SH4   /Branch to subroutine
      STA X     /Store shifted number
      LDA Y     /Load Y
      BSA SH4   /Branch to subroutine again
      STA Y     /Store shifted number
      HLT
X,    HEX 1234
Y,    HEX 4321
SH4,  HEX 0     /Store return address here
      CIL       /Circulate left once
      CIL
      CIL
      CIL       /Circulate left fourth time
      AND MSK   /Set AC(13-16) to zero
      BUN SH4 I /Return to main program
MSK,  HEX FFF0  /Mask operand
      END`,
  },
  {
    id: 'ones', name: 'Example 2: count the 1 bits of WRD', watch: ['CTR'], expect: { CTR: 6 }, freq: 50,
    desc: 'CIL shifts each bit into E, SZE tests it, ISZ CTR counts it, SZA stops when AC is empty. WRD = 62C1 → CTR = 6.',
    src: `      ORG 100
      CLE
      CLA
      STA CTR
      LDA WRD
      SZA
      BUN ROT
      BUN STP
ROT,  CIL
      SZE
      BUN AGN
      BUN ROT
AGN,  CLE
      ISZ CTR
      SZA
      BUN ROT
STP,  HLT
CTR,  HEX 0
WRD,  HEX 62C1
      END`,
  },
  {
    id: 'mve', name: 'Subroutine MVE: move a block of 16 words', watch: ['LAST'], expect: { LAST: 0xa00f }, freq: 50,
    desc: 'The three words after BSA MVE are its arguments (source 100h, destination 200h, count −16); ISZ MVE steps the return address past them. The source data is A000…A00F (blank on the slide). Watch 200h–20Fh fill.',
    src: `      BSA MVE   /Main program: branch to subroutine
      HEX 100   /1st address of source data
      HEX 200   /1st address of destination data
      DEC -16   /Number of items to move
      HLT
MVE,  HEX 0     /Subroutine MVE
      LDA MVE I /Bring address of source
      STA PT1   /Store in 1st pointer
      ISZ MVE   /Increment return address
      LDA MVE I /Bring address of destination
      STA PT2   /Store in 2nd pointer
      ISZ MVE   /Increment return address
      LDA MVE I /Bring number of items
      STA CTR   /Store in counter
      ISZ MVE   /Increment return address
LOP,  LDA PT1 I /Load source item
      STA PT2 I /Store in destination
      ISZ PT1   /Increment source pointer
      ISZ PT2   /Increment destination pointer
      ISZ CTR   /Increment counter
      BUN LOP   /Repeat 16 times
      BUN MVE I /Return to main program
PT1,  HEX 0
PT2,  HEX 0
CTR,  HEX 0
      ORG 100
${block}
      ORG 20F
LAST, HEX 0     /last destination word
      END`,
  },
  {
    id: 'chars', name: 'Example 1: split WRD into two characters', watch: ['CH1', 'CH2'], expect: { CH1: 0x003f, CH2: 0x00a2 },
    desc: 'CH1 = WRD AND 00FF; CH2 = (WRD AND FF00) rotated right 8 times by a subroutine. WRD = A23F → CH1 = 003F, CH2 = 00A2.',
    src: `      ORG 100
      LDA WRD
      AND LSB
      STA CH1
      LDA WRD
      AND MSB
      CLE
      BSA ROT
      STA CH2
      HLT
ROT,  HEX 0
${cir8}
      BUN ROT I
WRD,  HEX A23F
CH1,  HEX 0
CH2,  HEX 0
LSB,  HEX 00FF
MSB,  HEX FF00
      END`,
  },
  {
    // circuit-only: the circuit starts at PC = 0 with AC = 0, so set-up code loads AC; ArchLab's own 'addi' presets the registers instead
    id: 'ex10', name: 'Example 10: fetch and execute ADD 32E I', watch: ['OPND'], expect: { OPND: 0x8b9f },
    desc: 'PC = 3AF, AC = 7EC3, M[3AF] = 932E, M[32E] = 09AC, M[9AC] = 8B9F. Two set-up instructions at 0 load AC and jump to 3AF. After ADD: AC = 0A62, E = 1, DR = 8B9F (the HLT fetch then moves PC to 3B1).',
    src: `      LDA K     /set-up: AC = 7EC3
      BUN 3AF   /set-up: PC = 3AF
K,    HEX 7EC3
      ORG 32E
      HEX 09AC
      ORG 3AF
      ADD 32E I /= 932E
      HLT
      ORG 9AC
OPND, HEX 8B9F
      END`,
  },
];
