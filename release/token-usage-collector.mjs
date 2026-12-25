#!/usr/bin/env node

// src/token-usage-collector.mjs
import {
  chmod,
  mkdir,
  readFile as readFile3,
  readdir as readdir3,
  rename as rename2,
  rm as rm2,
  rmdir,
  stat as stat3,
  writeFile as writeFile2
} from "node:fs/promises";
import { createReadStream as createReadStream2, existsSync, realpathSync as realpathSync2 } from "node:fs";
import { homedir as homedir3, hostname, platform, arch } from "node:os";
import path4 from "node:path";
import { createHash as createHash3, randomUUID } from "node:crypto";
import { execFileSync as execFileSync2, spawnSync as spawnSync2 } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pipeline as pipeline2 } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import zlib3 from "node:zlib";

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/utils/utf-8.js
var charset;
(function(charset2) {
  charset2[charset2["BACKSPACE"] = 8] = "BACKSPACE";
  charset2[charset2["FORM_FEED"] = 12] = "FORM_FEED";
  charset2[charset2["NEWLINE"] = 10] = "NEWLINE";
  charset2[charset2["CARRIAGE_RETURN"] = 13] = "CARRIAGE_RETURN";
  charset2[charset2["TAB"] = 9] = "TAB";
  charset2[charset2["SPACE"] = 32] = "SPACE";
  charset2[charset2["EXCLAMATION_MARK"] = 33] = "EXCLAMATION_MARK";
  charset2[charset2["QUOTATION_MARK"] = 34] = "QUOTATION_MARK";
  charset2[charset2["NUMBER_SIGN"] = 35] = "NUMBER_SIGN";
  charset2[charset2["DOLLAR_SIGN"] = 36] = "DOLLAR_SIGN";
  charset2[charset2["PERCENT_SIGN"] = 37] = "PERCENT_SIGN";
  charset2[charset2["AMPERSAND"] = 38] = "AMPERSAND";
  charset2[charset2["APOSTROPHE"] = 39] = "APOSTROPHE";
  charset2[charset2["LEFT_PARENTHESIS"] = 40] = "LEFT_PARENTHESIS";
  charset2[charset2["RIGHT_PARENTHESIS"] = 41] = "RIGHT_PARENTHESIS";
  charset2[charset2["ASTERISK"] = 42] = "ASTERISK";
  charset2[charset2["PLUS_SIGN"] = 43] = "PLUS_SIGN";
  charset2[charset2["COMMA"] = 44] = "COMMA";
  charset2[charset2["HYPHEN_MINUS"] = 45] = "HYPHEN_MINUS";
  charset2[charset2["FULL_STOP"] = 46] = "FULL_STOP";
  charset2[charset2["SOLIDUS"] = 47] = "SOLIDUS";
  charset2[charset2["DIGIT_ZERO"] = 48] = "DIGIT_ZERO";
  charset2[charset2["DIGIT_ONE"] = 49] = "DIGIT_ONE";
  charset2[charset2["DIGIT_TWO"] = 50] = "DIGIT_TWO";
  charset2[charset2["DIGIT_THREE"] = 51] = "DIGIT_THREE";
  charset2[charset2["DIGIT_FOUR"] = 52] = "DIGIT_FOUR";
  charset2[charset2["DIGIT_FIVE"] = 53] = "DIGIT_FIVE";
  charset2[charset2["DIGIT_SIX"] = 54] = "DIGIT_SIX";
  charset2[charset2["DIGIT_SEVEN"] = 55] = "DIGIT_SEVEN";
  charset2[charset2["DIGIT_EIGHT"] = 56] = "DIGIT_EIGHT";
  charset2[charset2["DIGIT_NINE"] = 57] = "DIGIT_NINE";
  charset2[charset2["COLON"] = 58] = "COLON";
  charset2[charset2["SEMICOLON"] = 59] = "SEMICOLON";
  charset2[charset2["LESS_THAN_SIGN"] = 60] = "LESS_THAN_SIGN";
  charset2[charset2["EQUALS_SIGN"] = 61] = "EQUALS_SIGN";
  charset2[charset2["GREATER_THAN_SIGN"] = 62] = "GREATER_THAN_SIGN";
  charset2[charset2["QUESTION_MARK"] = 63] = "QUESTION_MARK";
  charset2[charset2["COMMERCIAL_AT"] = 64] = "COMMERCIAL_AT";
  charset2[charset2["LATIN_CAPITAL_LETTER_A"] = 65] = "LATIN_CAPITAL_LETTER_A";
  charset2[charset2["LATIN_CAPITAL_LETTER_B"] = 66] = "LATIN_CAPITAL_LETTER_B";
  charset2[charset2["LATIN_CAPITAL_LETTER_C"] = 67] = "LATIN_CAPITAL_LETTER_C";
  charset2[charset2["LATIN_CAPITAL_LETTER_D"] = 68] = "LATIN_CAPITAL_LETTER_D";
  charset2[charset2["LATIN_CAPITAL_LETTER_E"] = 69] = "LATIN_CAPITAL_LETTER_E";
  charset2[charset2["LATIN_CAPITAL_LETTER_F"] = 70] = "LATIN_CAPITAL_LETTER_F";
  charset2[charset2["LATIN_CAPITAL_LETTER_G"] = 71] = "LATIN_CAPITAL_LETTER_G";
  charset2[charset2["LATIN_CAPITAL_LETTER_H"] = 72] = "LATIN_CAPITAL_LETTER_H";
  charset2[charset2["LATIN_CAPITAL_LETTER_I"] = 73] = "LATIN_CAPITAL_LETTER_I";
  charset2[charset2["LATIN_CAPITAL_LETTER_J"] = 74] = "LATIN_CAPITAL_LETTER_J";
  charset2[charset2["LATIN_CAPITAL_LETTER_K"] = 75] = "LATIN_CAPITAL_LETTER_K";
  charset2[charset2["LATIN_CAPITAL_LETTER_L"] = 76] = "LATIN_CAPITAL_LETTER_L";
  charset2[charset2["LATIN_CAPITAL_LETTER_M"] = 77] = "LATIN_CAPITAL_LETTER_M";
  charset2[charset2["LATIN_CAPITAL_LETTER_N"] = 78] = "LATIN_CAPITAL_LETTER_N";
  charset2[charset2["LATIN_CAPITAL_LETTER_O"] = 79] = "LATIN_CAPITAL_LETTER_O";
  charset2[charset2["LATIN_CAPITAL_LETTER_P"] = 80] = "LATIN_CAPITAL_LETTER_P";
  charset2[charset2["LATIN_CAPITAL_LETTER_Q"] = 81] = "LATIN_CAPITAL_LETTER_Q";
  charset2[charset2["LATIN_CAPITAL_LETTER_R"] = 82] = "LATIN_CAPITAL_LETTER_R";
  charset2[charset2["LATIN_CAPITAL_LETTER_S"] = 83] = "LATIN_CAPITAL_LETTER_S";
  charset2[charset2["LATIN_CAPITAL_LETTER_T"] = 84] = "LATIN_CAPITAL_LETTER_T";
  charset2[charset2["LATIN_CAPITAL_LETTER_U"] = 85] = "LATIN_CAPITAL_LETTER_U";
  charset2[charset2["LATIN_CAPITAL_LETTER_V"] = 86] = "LATIN_CAPITAL_LETTER_V";
  charset2[charset2["LATIN_CAPITAL_LETTER_W"] = 87] = "LATIN_CAPITAL_LETTER_W";
  charset2[charset2["LATIN_CAPITAL_LETTER_X"] = 88] = "LATIN_CAPITAL_LETTER_X";
  charset2[charset2["LATIN_CAPITAL_LETTER_Y"] = 89] = "LATIN_CAPITAL_LETTER_Y";
  charset2[charset2["LATIN_CAPITAL_LETTER_Z"] = 90] = "LATIN_CAPITAL_LETTER_Z";
  charset2[charset2["LEFT_SQUARE_BRACKET"] = 91] = "LEFT_SQUARE_BRACKET";
  charset2[charset2["REVERSE_SOLIDUS"] = 92] = "REVERSE_SOLIDUS";
  charset2[charset2["RIGHT_SQUARE_BRACKET"] = 93] = "RIGHT_SQUARE_BRACKET";
  charset2[charset2["CIRCUMFLEX_ACCENT"] = 94] = "CIRCUMFLEX_ACCENT";
  charset2[charset2["LOW_LINE"] = 95] = "LOW_LINE";
  charset2[charset2["GRAVE_ACCENT"] = 96] = "GRAVE_ACCENT";
  charset2[charset2["LATIN_SMALL_LETTER_A"] = 97] = "LATIN_SMALL_LETTER_A";
  charset2[charset2["LATIN_SMALL_LETTER_B"] = 98] = "LATIN_SMALL_LETTER_B";
  charset2[charset2["LATIN_SMALL_LETTER_C"] = 99] = "LATIN_SMALL_LETTER_C";
  charset2[charset2["LATIN_SMALL_LETTER_D"] = 100] = "LATIN_SMALL_LETTER_D";
  charset2[charset2["LATIN_SMALL_LETTER_E"] = 101] = "LATIN_SMALL_LETTER_E";
  charset2[charset2["LATIN_SMALL_LETTER_F"] = 102] = "LATIN_SMALL_LETTER_F";
  charset2[charset2["LATIN_SMALL_LETTER_G"] = 103] = "LATIN_SMALL_LETTER_G";
  charset2[charset2["LATIN_SMALL_LETTER_H"] = 104] = "LATIN_SMALL_LETTER_H";
  charset2[charset2["LATIN_SMALL_LETTER_I"] = 105] = "LATIN_SMALL_LETTER_I";
  charset2[charset2["LATIN_SMALL_LETTER_J"] = 106] = "LATIN_SMALL_LETTER_J";
  charset2[charset2["LATIN_SMALL_LETTER_K"] = 107] = "LATIN_SMALL_LETTER_K";
  charset2[charset2["LATIN_SMALL_LETTER_L"] = 108] = "LATIN_SMALL_LETTER_L";
  charset2[charset2["LATIN_SMALL_LETTER_M"] = 109] = "LATIN_SMALL_LETTER_M";
  charset2[charset2["LATIN_SMALL_LETTER_N"] = 110] = "LATIN_SMALL_LETTER_N";
  charset2[charset2["LATIN_SMALL_LETTER_O"] = 111] = "LATIN_SMALL_LETTER_O";
  charset2[charset2["LATIN_SMALL_LETTER_P"] = 112] = "LATIN_SMALL_LETTER_P";
  charset2[charset2["LATIN_SMALL_LETTER_Q"] = 113] = "LATIN_SMALL_LETTER_Q";
  charset2[charset2["LATIN_SMALL_LETTER_R"] = 114] = "LATIN_SMALL_LETTER_R";
  charset2[charset2["LATIN_SMALL_LETTER_S"] = 115] = "LATIN_SMALL_LETTER_S";
  charset2[charset2["LATIN_SMALL_LETTER_T"] = 116] = "LATIN_SMALL_LETTER_T";
  charset2[charset2["LATIN_SMALL_LETTER_U"] = 117] = "LATIN_SMALL_LETTER_U";
  charset2[charset2["LATIN_SMALL_LETTER_V"] = 118] = "LATIN_SMALL_LETTER_V";
  charset2[charset2["LATIN_SMALL_LETTER_W"] = 119] = "LATIN_SMALL_LETTER_W";
  charset2[charset2["LATIN_SMALL_LETTER_X"] = 120] = "LATIN_SMALL_LETTER_X";
  charset2[charset2["LATIN_SMALL_LETTER_Y"] = 121] = "LATIN_SMALL_LETTER_Y";
  charset2[charset2["LATIN_SMALL_LETTER_Z"] = 122] = "LATIN_SMALL_LETTER_Z";
  charset2[charset2["LEFT_CURLY_BRACKET"] = 123] = "LEFT_CURLY_BRACKET";
  charset2[charset2["VERTICAL_LINE"] = 124] = "VERTICAL_LINE";
  charset2[charset2["RIGHT_CURLY_BRACKET"] = 125] = "RIGHT_CURLY_BRACKET";
  charset2[charset2["TILDE"] = 126] = "TILDE";
})(charset || (charset = {}));
var escapedSequences = {
  [charset.QUOTATION_MARK]: charset.QUOTATION_MARK,
  [charset.REVERSE_SOLIDUS]: charset.REVERSE_SOLIDUS,
  [charset.SOLIDUS]: charset.SOLIDUS,
  [charset.LATIN_SMALL_LETTER_B]: charset.BACKSPACE,
  [charset.LATIN_SMALL_LETTER_F]: charset.FORM_FEED,
  [charset.LATIN_SMALL_LETTER_N]: charset.NEWLINE,
  [charset.LATIN_SMALL_LETTER_R]: charset.CARRIAGE_RETURN,
  [charset.LATIN_SMALL_LETTER_T]: charset.TAB
};

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/utils/bufferedString.js
var NonBufferedString = class {
  constructor() {
    this.decoder = new TextDecoder("utf-8");
    this.strings = [];
    this.byteLength = 0;
  }
  appendChar(char) {
    this.strings.push(String.fromCharCode(char));
    this.byteLength += 1;
  }
  appendBuf(buf, start = 0, end = buf.length) {
    this.strings.push(this.decoder.decode(buf.subarray(start, end)));
    this.byteLength += end - start;
  }
  reset() {
    this.strings = [];
    this.byteLength = 0;
  }
  toString() {
    return this.strings.join("");
  }
};
var BufferedString = class {
  constructor(bufferSize) {
    this.decoder = new TextDecoder("utf-8");
    this.bufferOffset = 0;
    this.string = "";
    this.byteLength = 0;
    this.buffer = new Uint8Array(bufferSize);
  }
  appendChar(char) {
    if (this.bufferOffset >= this.buffer.length)
      this.flushStringBuffer();
    this.buffer[this.bufferOffset++] = char;
    this.byteLength += 1;
  }
  appendBuf(buf, start = 0, end = buf.length) {
    const size = end - start;
    if (this.bufferOffset + size > this.buffer.length)
      this.flushStringBuffer();
    this.buffer.set(buf.subarray(start, end), this.bufferOffset);
    this.bufferOffset += size;
    this.byteLength += size;
  }
  flushStringBuffer() {
    this.string += this.decoder.decode(this.buffer.subarray(0, this.bufferOffset));
    this.bufferOffset = 0;
  }
  reset() {
    this.string = "";
    this.bufferOffset = 0;
    this.byteLength = 0;
  }
  toString() {
    this.flushStringBuffer();
    return this.string;
  }
};

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/utils/types/tokenType.js
var TokenType;
(function(TokenType2) {
  TokenType2[TokenType2["LEFT_BRACE"] = 0] = "LEFT_BRACE";
  TokenType2[TokenType2["RIGHT_BRACE"] = 1] = "RIGHT_BRACE";
  TokenType2[TokenType2["LEFT_BRACKET"] = 2] = "LEFT_BRACKET";
  TokenType2[TokenType2["RIGHT_BRACKET"] = 3] = "RIGHT_BRACKET";
  TokenType2[TokenType2["COLON"] = 4] = "COLON";
  TokenType2[TokenType2["COMMA"] = 5] = "COMMA";
  TokenType2[TokenType2["TRUE"] = 6] = "TRUE";
  TokenType2[TokenType2["FALSE"] = 7] = "FALSE";
  TokenType2[TokenType2["NULL"] = 8] = "NULL";
  TokenType2[TokenType2["STRING"] = 9] = "STRING";
  TokenType2[TokenType2["NUMBER"] = 10] = "NUMBER";
  TokenType2[TokenType2["SEPARATOR"] = 11] = "SEPARATOR";
})(TokenType || (TokenType = {}));
var tokenType_default = TokenType;

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/tokenizer.js
var TokenizerStates;
(function(TokenizerStates2) {
  TokenizerStates2[TokenizerStates2["START"] = 0] = "START";
  TokenizerStates2[TokenizerStates2["ENDED"] = 1] = "ENDED";
  TokenizerStates2[TokenizerStates2["ERROR"] = 2] = "ERROR";
  TokenizerStates2[TokenizerStates2["TRUE1"] = 3] = "TRUE1";
  TokenizerStates2[TokenizerStates2["TRUE2"] = 4] = "TRUE2";
  TokenizerStates2[TokenizerStates2["TRUE3"] = 5] = "TRUE3";
  TokenizerStates2[TokenizerStates2["FALSE1"] = 6] = "FALSE1";
  TokenizerStates2[TokenizerStates2["FALSE2"] = 7] = "FALSE2";
  TokenizerStates2[TokenizerStates2["FALSE3"] = 8] = "FALSE3";
  TokenizerStates2[TokenizerStates2["FALSE4"] = 9] = "FALSE4";
  TokenizerStates2[TokenizerStates2["NULL1"] = 10] = "NULL1";
  TokenizerStates2[TokenizerStates2["NULL2"] = 11] = "NULL2";
  TokenizerStates2[TokenizerStates2["NULL3"] = 12] = "NULL3";
  TokenizerStates2[TokenizerStates2["STRING_DEFAULT"] = 13] = "STRING_DEFAULT";
  TokenizerStates2[TokenizerStates2["STRING_AFTER_BACKSLASH"] = 14] = "STRING_AFTER_BACKSLASH";
  TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_1"] = 15] = "STRING_UNICODE_DIGIT_1";
  TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_2"] = 16] = "STRING_UNICODE_DIGIT_2";
  TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_3"] = 17] = "STRING_UNICODE_DIGIT_3";
  TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_4"] = 18] = "STRING_UNICODE_DIGIT_4";
  TokenizerStates2[TokenizerStates2["STRING_INCOMPLETE_CHAR"] = 19] = "STRING_INCOMPLETE_CHAR";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_MINUS"] = 20] = "NUMBER_AFTER_INITIAL_MINUS";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_ZERO"] = 21] = "NUMBER_AFTER_INITIAL_ZERO";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_NON_ZERO"] = 22] = "NUMBER_AFTER_INITIAL_NON_ZERO";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_FULL_STOP"] = 23] = "NUMBER_AFTER_FULL_STOP";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_DECIMAL"] = 24] = "NUMBER_AFTER_DECIMAL";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E"] = 25] = "NUMBER_AFTER_E";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E_AND_SIGN"] = 26] = "NUMBER_AFTER_E_AND_SIGN";
  TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E_AND_DIGIT"] = 27] = "NUMBER_AFTER_E_AND_DIGIT";
  TokenizerStates2[TokenizerStates2["SEPARATOR"] = 28] = "SEPARATOR";
  TokenizerStates2[TokenizerStates2["BOM_OR_START"] = 29] = "BOM_OR_START";
  TokenizerStates2[TokenizerStates2["BOM"] = 30] = "BOM";
})(TokenizerStates || (TokenizerStates = {}));
function TokenizerStateToString(tokenizerState) {
  return [
    "START",
    "ENDED",
    "ERROR",
    "TRUE1",
    "TRUE2",
    "TRUE3",
    "FALSE1",
    "FALSE2",
    "FALSE3",
    "FALSE4",
    "NULL1",
    "NULL2",
    "NULL3",
    "STRING_DEFAULT",
    "STRING_AFTER_BACKSLASH",
    "STRING_UNICODE_DIGIT_1",
    "STRING_UNICODE_DIGIT_2",
    "STRING_UNICODE_DIGIT_3",
    "STRING_UNICODE_DIGIT_4",
    "STRING_INCOMPLETE_CHAR",
    "NUMBER_AFTER_INITIAL_MINUS",
    "NUMBER_AFTER_INITIAL_ZERO",
    "NUMBER_AFTER_INITIAL_NON_ZERO",
    "NUMBER_AFTER_FULL_STOP",
    "NUMBER_AFTER_DECIMAL",
    "NUMBER_AFTER_E",
    "NUMBER_AFTER_E_AND_SIGN",
    "NUMBER_AFTER_E_AND_DIGIT",
    "SEPARATOR",
    "BOM_OR_START",
    "BOM"
  ][tokenizerState];
}
var defaultOpts = {
  stringBufferSize: 0,
  numberBufferSize: 0,
  separator: void 0,
  emitPartialTokens: false
};
var TokenizerError = class _TokenizerError extends Error {
  constructor(message) {
    super(message);
    Object.setPrototypeOf(this, _TokenizerError.prototype);
  }
};
var Tokenizer = class {
  constructor(opts) {
    this.state = TokenizerStates.BOM_OR_START;
    this.bomIndex = 0;
    this.separatorIndex = 0;
    this.escapedCharsByteLength = 0;
    this.bytes_remaining = 0;
    this.bytes_in_sequence = 0;
    this.char_split_buffer = new Uint8Array(4);
    this.encoder = new TextEncoder();
    this.offset = -1;
    opts = Object.assign(Object.assign({}, defaultOpts), opts);
    this.emitPartialTokens = opts.emitPartialTokens === true;
    this.bufferedString = opts.stringBufferSize && opts.stringBufferSize > 4 ? new BufferedString(opts.stringBufferSize) : new NonBufferedString();
    this.bufferedNumber = opts.numberBufferSize && opts.numberBufferSize > 0 ? new BufferedString(opts.numberBufferSize) : new NonBufferedString();
    this.separator = opts.separator;
    this.separatorBytes = opts.separator ? this.encoder.encode(opts.separator) : void 0;
  }
  get isEnded() {
    return this.state === TokenizerStates.ENDED;
  }
  write(input) {
    try {
      let buffer;
      if (input instanceof Uint8Array) {
        buffer = input;
      } else if (typeof input === "string") {
        buffer = this.encoder.encode(input);
      } else if (Array.isArray(input)) {
        buffer = Uint8Array.from(input);
      } else if (ArrayBuffer.isView(input)) {
        buffer = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      } else {
        throw new TypeError("Unexpected type. The `write` function only accepts Arrays, TypedArrays and Strings.");
      }
      for (let i = 0; i < buffer.length; i += 1) {
        const n = buffer[i];
        switch (this.state) {
          // @ts-expect-error fall through case
          case TokenizerStates.BOM_OR_START:
            if (input instanceof Uint8Array && n === 239) {
              this.bom = [239, 187, 191];
              this.bomIndex += 1;
              this.state = TokenizerStates.BOM;
              continue;
            }
            if (input instanceof Uint16Array) {
              if (n === 254) {
                this.bom = [254, 255];
                this.bomIndex += 1;
                this.state = TokenizerStates.BOM;
                continue;
              }
              if (n === 255) {
                this.bom = [255, 254];
                this.bomIndex += 1;
                this.state = TokenizerStates.BOM;
                continue;
              }
            }
            if (input instanceof Uint32Array) {
              if (n === 0) {
                this.bom = [0, 0, 254, 255];
                this.bomIndex += 1;
                this.state = TokenizerStates.BOM;
                continue;
              }
              if (n === 255) {
                this.bom = [255, 254, 0, 0];
                this.bomIndex += 1;
                this.state = TokenizerStates.BOM;
                continue;
              }
            }
          // eslint-disable-next-line no-fallthrough
          case TokenizerStates.START:
            this.offset += 1;
            if (this.separatorBytes && n === this.separatorBytes[0]) {
              if (this.separatorBytes.length === 1) {
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.SEPARATOR,
                  value: this.separator,
                  offset: this.offset + this.separatorBytes.length - 1
                });
                continue;
              }
              this.state = TokenizerStates.SEPARATOR;
              continue;
            }
            if (n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB) {
              continue;
            }
            if (n === charset.LEFT_CURLY_BRACKET) {
              this.onToken({
                token: tokenType_default.LEFT_BRACE,
                value: "{",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.RIGHT_CURLY_BRACKET) {
              this.onToken({
                token: tokenType_default.RIGHT_BRACE,
                value: "}",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.LEFT_SQUARE_BRACKET) {
              this.onToken({
                token: tokenType_default.LEFT_BRACKET,
                value: "[",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.RIGHT_SQUARE_BRACKET) {
              this.onToken({
                token: tokenType_default.RIGHT_BRACKET,
                value: "]",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.COLON) {
              this.onToken({
                token: tokenType_default.COLON,
                value: ":",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.COMMA) {
              this.onToken({
                token: tokenType_default.COMMA,
                value: ",",
                offset: this.offset
              });
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_T) {
              this.state = TokenizerStates.TRUE1;
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_F) {
              this.state = TokenizerStates.FALSE1;
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_N) {
              this.state = TokenizerStates.NULL1;
              continue;
            }
            if (n === charset.QUOTATION_MARK) {
              this.bufferedString.reset();
              this.escapedCharsByteLength = 0;
              this.state = TokenizerStates.STRING_DEFAULT;
              continue;
            }
            if (n >= charset.DIGIT_ONE && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.reset();
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO;
              continue;
            }
            if (n === charset.DIGIT_ZERO) {
              this.bufferedNumber.reset();
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_INITIAL_ZERO;
              continue;
            }
            if (n === charset.HYPHEN_MINUS) {
              this.bufferedNumber.reset();
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_INITIAL_MINUS;
              continue;
            }
            break;
          // STRING
          case TokenizerStates.STRING_DEFAULT:
            if (n === charset.QUOTATION_MARK) {
              const string = this.bufferedString.toString();
              this.state = TokenizerStates.START;
              this.onToken({
                token: tokenType_default.STRING,
                value: string,
                offset: this.offset
              });
              this.offset += this.escapedCharsByteLength + this.bufferedString.byteLength + 1;
              continue;
            }
            if (n === charset.REVERSE_SOLIDUS) {
              this.state = TokenizerStates.STRING_AFTER_BACKSLASH;
              continue;
            }
            if (n >= 128) {
              if (n >= 194 && n <= 223) {
                this.bytes_in_sequence = 2;
              } else if (n <= 239) {
                this.bytes_in_sequence = 3;
              } else {
                this.bytes_in_sequence = 4;
              }
              if (this.bytes_in_sequence <= buffer.length - i) {
                this.bufferedString.appendBuf(buffer, i, i + this.bytes_in_sequence);
                i += this.bytes_in_sequence - 1;
                continue;
              }
              this.bytes_remaining = i + this.bytes_in_sequence - buffer.length;
              this.char_split_buffer.set(buffer.subarray(i));
              i = buffer.length - 1;
              this.state = TokenizerStates.STRING_INCOMPLETE_CHAR;
              continue;
            }
            if (n >= charset.SPACE) {
              this.bufferedString.appendChar(n);
              continue;
            }
            break;
          case TokenizerStates.STRING_INCOMPLETE_CHAR:
            this.char_split_buffer.set(buffer.subarray(i, i + this.bytes_remaining), this.bytes_in_sequence - this.bytes_remaining);
            this.bufferedString.appendBuf(this.char_split_buffer, 0, this.bytes_in_sequence);
            i = this.bytes_remaining - 1;
            this.state = TokenizerStates.STRING_DEFAULT;
            continue;
          case TokenizerStates.STRING_AFTER_BACKSLASH:
            const controlChar = escapedSequences[n];
            if (controlChar) {
              this.bufferedString.appendChar(controlChar);
              this.escapedCharsByteLength += 1;
              this.state = TokenizerStates.STRING_DEFAULT;
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_U) {
              this.unicode = "";
              this.state = TokenizerStates.STRING_UNICODE_DIGIT_1;
              continue;
            }
            break;
          case TokenizerStates.STRING_UNICODE_DIGIT_1:
          case TokenizerStates.STRING_UNICODE_DIGIT_2:
          case TokenizerStates.STRING_UNICODE_DIGIT_3:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE || n >= charset.LATIN_CAPITAL_LETTER_A && n <= charset.LATIN_CAPITAL_LETTER_F || n >= charset.LATIN_SMALL_LETTER_A && n <= charset.LATIN_SMALL_LETTER_F) {
              this.unicode += String.fromCharCode(n);
              this.state += 1;
              continue;
            }
            break;
          case TokenizerStates.STRING_UNICODE_DIGIT_4:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE || n >= charset.LATIN_CAPITAL_LETTER_A && n <= charset.LATIN_CAPITAL_LETTER_F || n >= charset.LATIN_SMALL_LETTER_A && n <= charset.LATIN_SMALL_LETTER_F) {
              const intVal = parseInt(this.unicode + String.fromCharCode(n), 16);
              let unicodeString;
              if (this.highSurrogate === void 0) {
                if (intVal >= 55296 && intVal <= 56319) {
                  this.highSurrogate = intVal;
                  this.state = TokenizerStates.STRING_DEFAULT;
                  continue;
                } else {
                  unicodeString = String.fromCharCode(intVal);
                }
              } else {
                if (intVal >= 56320 && intVal <= 57343) {
                  unicodeString = String.fromCharCode(this.highSurrogate, intVal);
                } else {
                  unicodeString = String.fromCharCode(this.highSurrogate);
                }
                this.highSurrogate = void 0;
              }
              const unicodeBuffer = this.encoder.encode(unicodeString);
              this.bufferedString.appendBuf(unicodeBuffer);
              this.escapedCharsByteLength += 6 - unicodeBuffer.byteLength;
              this.state = TokenizerStates.STRING_DEFAULT;
              continue;
            }
            break;
          // Number
          case TokenizerStates.NUMBER_AFTER_INITIAL_MINUS:
            if (n === charset.DIGIT_ZERO) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_INITIAL_ZERO;
              continue;
            }
            if (n >= charset.DIGIT_ONE && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO;
              continue;
            }
            break;
          case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
            if (n === charset.FULL_STOP) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_FULL_STOP;
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_E;
              continue;
            }
            i -= 1;
            this.state = TokenizerStates.START;
            this.emitNumber();
            continue;
          case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              continue;
            }
            if (n === charset.FULL_STOP) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_FULL_STOP;
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_E;
              continue;
            }
            i -= 1;
            this.state = TokenizerStates.START;
            this.emitNumber();
            continue;
          case TokenizerStates.NUMBER_AFTER_FULL_STOP:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_DECIMAL;
              continue;
            }
            break;
          case TokenizerStates.NUMBER_AFTER_DECIMAL:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              continue;
            }
            if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_E;
              continue;
            }
            i -= 1;
            this.state = TokenizerStates.START;
            this.emitNumber();
            continue;
          // @ts-expect-error fall through case
          case TokenizerStates.NUMBER_AFTER_E:
            if (n === charset.PLUS_SIGN || n === charset.HYPHEN_MINUS) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_E_AND_SIGN;
              continue;
            }
          // eslint-disable-next-line no-fallthrough
          case TokenizerStates.NUMBER_AFTER_E_AND_SIGN:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              this.state = TokenizerStates.NUMBER_AFTER_E_AND_DIGIT;
              continue;
            }
            break;
          case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
            if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
              this.bufferedNumber.appendChar(n);
              continue;
            }
            i -= 1;
            this.state = TokenizerStates.START;
            this.emitNumber();
            continue;
          // TRUE
          case TokenizerStates.TRUE1:
            if (n === charset.LATIN_SMALL_LETTER_R) {
              this.state = TokenizerStates.TRUE2;
              continue;
            }
            break;
          case TokenizerStates.TRUE2:
            if (n === charset.LATIN_SMALL_LETTER_U) {
              this.state = TokenizerStates.TRUE3;
              continue;
            }
            break;
          case TokenizerStates.TRUE3:
            if (n === charset.LATIN_SMALL_LETTER_E) {
              this.state = TokenizerStates.START;
              this.onToken({
                token: tokenType_default.TRUE,
                value: true,
                offset: this.offset
              });
              this.offset += 3;
              continue;
            }
            break;
          // FALSE
          case TokenizerStates.FALSE1:
            if (n === charset.LATIN_SMALL_LETTER_A) {
              this.state = TokenizerStates.FALSE2;
              continue;
            }
            break;
          case TokenizerStates.FALSE2:
            if (n === charset.LATIN_SMALL_LETTER_L) {
              this.state = TokenizerStates.FALSE3;
              continue;
            }
            break;
          case TokenizerStates.FALSE3:
            if (n === charset.LATIN_SMALL_LETTER_S) {
              this.state = TokenizerStates.FALSE4;
              continue;
            }
            break;
          case TokenizerStates.FALSE4:
            if (n === charset.LATIN_SMALL_LETTER_E) {
              this.state = TokenizerStates.START;
              this.onToken({
                token: tokenType_default.FALSE,
                value: false,
                offset: this.offset
              });
              this.offset += 4;
              continue;
            }
            break;
          // NULL
          case TokenizerStates.NULL1:
            if (n === charset.LATIN_SMALL_LETTER_U) {
              this.state = TokenizerStates.NULL2;
              continue;
            }
            break;
          case TokenizerStates.NULL2:
            if (n === charset.LATIN_SMALL_LETTER_L) {
              this.state = TokenizerStates.NULL3;
              continue;
            }
            break;
          case TokenizerStates.NULL3:
            if (n === charset.LATIN_SMALL_LETTER_L) {
              this.state = TokenizerStates.START;
              this.onToken({
                token: tokenType_default.NULL,
                value: null,
                offset: this.offset
              });
              this.offset += 3;
              continue;
            }
            break;
          case TokenizerStates.SEPARATOR:
            this.separatorIndex += 1;
            if (!this.separatorBytes || n !== this.separatorBytes[this.separatorIndex]) {
              break;
            }
            if (this.separatorIndex === this.separatorBytes.length - 1) {
              this.state = TokenizerStates.START;
              this.onToken({
                token: tokenType_default.SEPARATOR,
                value: this.separator,
                offset: this.offset + this.separatorIndex
              });
              this.separatorIndex = 0;
            }
            continue;
          // BOM support
          case TokenizerStates.BOM:
            if (n === this.bom[this.bomIndex]) {
              if (this.bomIndex === this.bom.length - 1) {
                this.state = TokenizerStates.START;
                this.bom = void 0;
                this.bomIndex = 0;
                continue;
              }
              this.bomIndex += 1;
              continue;
            }
            break;
          case TokenizerStates.ENDED:
            if (n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB) {
              continue;
            }
        }
        throw new TokenizerError(`Unexpected "${String.fromCharCode(n)}" at position "${i}" in state ${TokenizerStateToString(this.state)}`);
      }
      if (this.emitPartialTokens) {
        switch (this.state) {
          case TokenizerStates.TRUE1:
          case TokenizerStates.TRUE2:
          case TokenizerStates.TRUE3:
            this.onToken({
              token: tokenType_default.TRUE,
              value: true,
              offset: this.offset,
              partial: true
            });
            break;
          case TokenizerStates.FALSE1:
          case TokenizerStates.FALSE2:
          case TokenizerStates.FALSE3:
          case TokenizerStates.FALSE4:
            this.onToken({
              token: tokenType_default.FALSE,
              value: false,
              offset: this.offset,
              partial: true
            });
            break;
          case TokenizerStates.NULL1:
          case TokenizerStates.NULL2:
          case TokenizerStates.NULL3:
            this.onToken({
              token: tokenType_default.NULL,
              value: null,
              offset: this.offset,
              partial: true
            });
            break;
          case TokenizerStates.STRING_DEFAULT: {
            const string = this.bufferedString.toString();
            this.onToken({
              token: tokenType_default.STRING,
              value: string,
              offset: this.offset,
              partial: true
            });
            break;
          }
          case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
          case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
          case TokenizerStates.NUMBER_AFTER_DECIMAL:
          case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
            try {
              this.onToken({
                token: tokenType_default.NUMBER,
                value: this.parseNumber(this.bufferedNumber.toString()),
                offset: this.offset,
                partial: true
              });
            } catch (_a) {
            }
        }
      }
    } catch (err) {
      this.error(err);
    }
  }
  emitNumber() {
    this.onToken({
      token: tokenType_default.NUMBER,
      value: this.parseNumber(this.bufferedNumber.toString()),
      offset: this.offset
    });
    this.offset += this.bufferedNumber.byteLength - 1;
  }
  parseNumber(numberStr) {
    return Number(numberStr);
  }
  error(err) {
    if (this.state !== TokenizerStates.ENDED) {
      this.state = TokenizerStates.ERROR;
    }
    this.onError(err);
  }
  end() {
    switch (this.state) {
      case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
      case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
      case TokenizerStates.NUMBER_AFTER_DECIMAL:
      case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
        this.state = TokenizerStates.ENDED;
        this.emitNumber();
        this.onEnd();
        break;
      case TokenizerStates.BOM_OR_START:
      case TokenizerStates.START:
      case TokenizerStates.ERROR:
      case TokenizerStates.SEPARATOR:
        this.state = TokenizerStates.ENDED;
        this.onEnd();
        break;
      default:
        this.error(new TokenizerError(`Tokenizer ended in the middle of a token (state: ${TokenizerStateToString(this.state)}). Either not all the data was received or the data was invalid.`));
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onToken(parsedToken) {
    throw new TokenizerError(`Can't emit tokens before the "onToken" callback has been set up.`);
  }
  onError(err) {
    throw err;
  }
  onEnd() {
  }
};

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/utils/types/stackElement.js
var TokenParserMode;
(function(TokenParserMode2) {
  TokenParserMode2[TokenParserMode2["OBJECT"] = 0] = "OBJECT";
  TokenParserMode2[TokenParserMode2["ARRAY"] = 1] = "ARRAY";
})(TokenParserMode || (TokenParserMode = {}));

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/tokenparser.js
var TokenParserState;
(function(TokenParserState2) {
  TokenParserState2[TokenParserState2["VALUE"] = 0] = "VALUE";
  TokenParserState2[TokenParserState2["KEY"] = 1] = "KEY";
  TokenParserState2[TokenParserState2["COLON"] = 2] = "COLON";
  TokenParserState2[TokenParserState2["COMMA"] = 3] = "COMMA";
  TokenParserState2[TokenParserState2["ENDED"] = 4] = "ENDED";
  TokenParserState2[TokenParserState2["ERROR"] = 5] = "ERROR";
  TokenParserState2[TokenParserState2["SEPARATOR"] = 6] = "SEPARATOR";
})(TokenParserState || (TokenParserState = {}));
function TokenParserStateToString(state) {
  return ["VALUE", "KEY", "COLON", "COMMA", "ENDED", "ERROR", "SEPARATOR"][state];
}
var defaultOpts2 = {
  paths: void 0,
  keepStack: true,
  separator: void 0,
  emitPartialValues: false
};
var TokenParserError = class _TokenParserError extends Error {
  constructor(message) {
    super(message);
    Object.setPrototypeOf(this, _TokenParserError.prototype);
  }
};
var TokenParser = class {
  constructor(opts) {
    this.state = TokenParserState.VALUE;
    this.mode = void 0;
    this.key = void 0;
    this.value = void 0;
    this.stack = [];
    opts = Object.assign(Object.assign({}, defaultOpts2), opts);
    if (opts.paths) {
      this.paths = opts.paths.map((path5) => {
        if (path5 === void 0 || path5 === "$*")
          return void 0;
        if (!path5.startsWith("$"))
          throw new TokenParserError(`Invalid selector "${path5}". Should start with "$".`);
        const pathParts = path5.split(".").slice(1);
        if (pathParts.includes(""))
          throw new TokenParserError(`Invalid selector "${path5}". ".." syntax not supported.`);
        return pathParts;
      });
    }
    this.keepStack = opts.keepStack || false;
    this.separator = opts.separator;
    if (!opts.emitPartialValues) {
      this.emitPartial = () => {
      };
    }
  }
  shouldEmit() {
    if (!this.paths)
      return true;
    return this.paths.some((path5) => {
      var _a;
      if (path5 === void 0)
        return true;
      if (path5.length !== this.stack.length)
        return false;
      for (let i = 0; i < path5.length - 1; i++) {
        const selector2 = path5[i];
        const key = this.stack[i + 1].key;
        if (selector2 === "*")
          continue;
        if (selector2 !== (key === null || key === void 0 ? void 0 : key.toString()))
          return false;
      }
      const selector = path5[path5.length - 1];
      if (selector === "*")
        return true;
      return selector === ((_a = this.key) === null || _a === void 0 ? void 0 : _a.toString());
    });
  }
  push() {
    this.stack.push({
      key: this.key,
      value: this.value,
      mode: this.mode,
      emit: this.shouldEmit()
    });
  }
  pop() {
    const value = this.value;
    let emit;
    ({
      key: this.key,
      value: this.value,
      mode: this.mode,
      emit
    } = this.stack.pop());
    this.state = this.mode !== void 0 ? TokenParserState.COMMA : TokenParserState.VALUE;
    this.emit(value, emit);
  }
  emit(value, emit) {
    if (!this.keepStack && this.value && this.stack.every((item) => !item.emit)) {
      delete this.value[this.key];
    }
    if (emit) {
      this.onValue({
        value,
        key: this.key,
        parent: this.value,
        stack: this.stack
      });
    }
    if (this.stack.length === 0) {
      if (this.separator) {
        this.state = TokenParserState.SEPARATOR;
      } else if (this.separator === void 0) {
        this.end();
      }
    }
  }
  emitPartial(value) {
    if (!this.shouldEmit())
      return;
    if (this.state === TokenParserState.KEY) {
      this.onValue({
        value: void 0,
        key: value,
        parent: this.value,
        stack: this.stack,
        partial: true
      });
      return;
    }
    this.onValue({
      value,
      key: this.key,
      parent: this.value,
      stack: this.stack,
      partial: true
    });
  }
  get isEnded() {
    return this.state === TokenParserState.ENDED;
  }
  write({ token, value, partial }) {
    try {
      if (partial) {
        this.emitPartial(value);
        return;
      }
      if (this.state === TokenParserState.VALUE) {
        if (token === tokenType_default.STRING || token === tokenType_default.NUMBER || token === tokenType_default.TRUE || token === tokenType_default.FALSE || token === tokenType_default.NULL) {
          if (this.mode === TokenParserMode.OBJECT) {
            this.value[this.key] = value;
            this.state = TokenParserState.COMMA;
          } else if (this.mode === TokenParserMode.ARRAY) {
            this.value.push(value);
            this.state = TokenParserState.COMMA;
          }
          this.emit(value, this.shouldEmit());
          return;
        }
        if (token === tokenType_default.LEFT_BRACE) {
          this.push();
          if (this.mode === TokenParserMode.OBJECT) {
            this.value = this.value[this.key] = {};
          } else if (this.mode === TokenParserMode.ARRAY) {
            const val = {};
            this.value.push(val);
            this.value = val;
          } else {
            this.value = {};
          }
          this.mode = TokenParserMode.OBJECT;
          this.state = TokenParserState.KEY;
          this.key = void 0;
          this.emitPartial();
          return;
        }
        if (token === tokenType_default.LEFT_BRACKET) {
          this.push();
          if (this.mode === TokenParserMode.OBJECT) {
            this.value = this.value[this.key] = [];
          } else if (this.mode === TokenParserMode.ARRAY) {
            const val = [];
            this.value.push(val);
            this.value = val;
          } else {
            this.value = [];
          }
          this.mode = TokenParserMode.ARRAY;
          this.state = TokenParserState.VALUE;
          this.key = 0;
          this.emitPartial();
          return;
        }
        if (this.mode === TokenParserMode.ARRAY && token === tokenType_default.RIGHT_BRACKET && this.value.length === 0) {
          this.pop();
          return;
        }
      }
      if (this.state === TokenParserState.KEY) {
        if (token === tokenType_default.STRING) {
          this.key = value;
          this.state = TokenParserState.COLON;
          this.emitPartial();
          return;
        }
        if (token === tokenType_default.RIGHT_BRACE && Object.keys(this.value).length === 0) {
          this.pop();
          return;
        }
      }
      if (this.state === TokenParserState.COLON) {
        if (token === tokenType_default.COLON) {
          this.state = TokenParserState.VALUE;
          return;
        }
      }
      if (this.state === TokenParserState.COMMA) {
        if (token === tokenType_default.COMMA) {
          if (this.mode === TokenParserMode.ARRAY) {
            this.state = TokenParserState.VALUE;
            this.key += 1;
            return;
          }
          if (this.mode === TokenParserMode.OBJECT) {
            this.state = TokenParserState.KEY;
            return;
          }
        }
        if (token === tokenType_default.RIGHT_BRACE && this.mode === TokenParserMode.OBJECT || token === tokenType_default.RIGHT_BRACKET && this.mode === TokenParserMode.ARRAY) {
          this.pop();
          return;
        }
      }
      if (this.state === TokenParserState.SEPARATOR) {
        if (token === tokenType_default.SEPARATOR && value === this.separator) {
          this.state = TokenParserState.VALUE;
          return;
        }
      }
      if (token === tokenType_default.SEPARATOR && this.state !== TokenParserState.SEPARATOR && Array.from(value).map((n) => n.charCodeAt(0)).every((n) => n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB)) {
        return;
      }
      throw new TokenParserError(`Unexpected ${tokenType_default[token]} (${JSON.stringify(value)}) in state ${TokenParserStateToString(this.state)}`);
    } catch (err) {
      this.error(err);
    }
  }
  error(err) {
    if (this.state !== TokenParserState.ENDED) {
      this.state = TokenParserState.ERROR;
    }
    this.onError(err);
  }
  end() {
    if (this.state !== TokenParserState.VALUE && this.state !== TokenParserState.SEPARATOR || this.stack.length > 0) {
      this.error(new Error(`Parser ended in mid-parsing (state: ${TokenParserStateToString(this.state)}). Either not all the data was received or the data was invalid.`));
    } else {
      this.state = TokenParserState.ENDED;
      this.onEnd();
    }
  }
  /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
  onValue(parsedElementInfo) {
    throw new TokenParserError(`Can't emit data before the "onValue" callback has been set up.`);
  }
  onError(err) {
    throw err;
  }
  onEnd() {
  }
};

// ../../node_modules/.pnpm/@streamparser+json@0.0.22/node_modules/@streamparser/json/dist/mjs/jsonparser.js
var JSONParser = class {
  constructor(opts = {}) {
    this.tokenizer = new Tokenizer(opts);
    this.tokenParser = new TokenParser(opts);
    this.tokenizer.onToken = this.tokenParser.write.bind(this.tokenParser);
    this.tokenizer.onEnd = () => {
      if (!this.tokenParser.isEnded)
        this.tokenParser.end();
    };
    this.tokenParser.onError = this.tokenizer.error.bind(this.tokenizer);
    this.tokenParser.onEnd = () => {
      if (!this.tokenizer.isEnded)
        this.tokenizer.end();
    };
  }
  get isEnded() {
    return this.tokenizer.isEnded && this.tokenParser.isEnded;
  }
  write(input) {
    this.tokenizer.write(input);
  }
  end() {
    this.tokenizer.end();
  }
  set onToken(cb) {
    this.tokenizer.onToken = (parsedToken) => {
      cb(parsedToken);
      this.tokenParser.write(parsedToken);
    };
  }
  set onValue(cb) {
    this.tokenParser.onValue = cb;
  }
  set onError(cb) {
    this.tokenizer.onError = cb;
  }
  set onEnd(cb) {
    this.tokenParser.onEnd = () => {
      if (!this.tokenizer.isEnded)
        this.tokenizer.end();
      cb.call(this.tokenParser);
    };
  }
};

// src/antigravity.mjs
import {
  accessSync,
  chmodSync,
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { lstat, readdir, realpath, stat } from "node:fs/promises";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
var ANTIGRAVITY_SOURCE = "Antigravity";
var ANTIGRAVITY_RETENTION_DAYS = 31;
var MAX_METADATA_BYTES = 64 * 1024 * 1024;
var MAX_SQLITE_CLI_METADATA_BYTES = 32 * 1024 * 1024;
var MAX_TOKEN_COUNT = 1e12;
var GOOGLE_PROVIDERS = /* @__PURE__ */ new Set([3, 24, 30]);
var LEGACY_MODELS = /* @__PURE__ */ new Map([
  [246, "gemini-2.5-pro"],
  [312, "gemini-2.5-flash"],
  [313, "gemini-2.5-flash-thinking"],
  [329, "gemini-2.5-flash-thinking"],
  [330, "gemini-2.5-flash-lite"],
  [281, "claude-sonnet-4"],
  [282, "claude-sonnet-4"],
  [290, "claude-opus-4"],
  [291, "claude-opus-4"],
  [333, "claude-4.5-sonnet"],
  [334, "claude-4.5-sonnet"],
  [340, "claude-4.5-haiku"],
  [341, "claude-4.5-haiku"],
  [342, "gpt-oss-120b-medium"]
]);
function readVarint(bytes, cursor) {
  let result = 0n;
  for (let shift = 0n; shift <= 63n; shift += 7n) {
    const byte = bytes[cursor.offset++];
    if (byte === void 0 || shift === 63n && byte > 1) {
      throw new Error("Invalid Antigravity protobuf varint");
    }
    result |= BigInt(byte & 127) << shift;
    if ((byte & 128) === 0) return result;
  }
  throw new Error("Invalid Antigravity protobuf varint");
}
function fields(bytes, wanted) {
  const result = /* @__PURE__ */ new Map();
  if (!bytes) return result;
  const cursor = { offset: 0 };
  while (cursor.offset < bytes.length) {
    const tag = readVarint(bytes, cursor);
    const number = Number(tag >> 3n);
    const wire = Number(tag & 7n);
    if (number === 0 || number > 536870911) {
      throw new Error("Invalid Antigravity protobuf tag");
    }
    let value;
    if (wire === 0) {
      value = readVarint(bytes, cursor);
    } else {
      const length = wire === 2 ? Number(readVarint(bytes, cursor)) : { 1: 8, 5: 4 }[wire];
      if (!Number.isSafeInteger(length) || length > bytes.length - cursor.offset) {
        throw new Error("Invalid Antigravity protobuf field length");
      }
      const end = cursor.offset + length;
      if (wire === 2 && wanted.includes(number)) value = bytes.subarray(cursor.offset, end);
      cursor.offset = end;
    }
    if (value === void 0 || !wanted.includes(number)) continue;
    if (!result.has(number)) result.set(number, []);
    result.get(number).push(value);
  }
  return result;
}
function firstBytes(values, number) {
  return values.get(number)?.find(Buffer.isBuffer);
}
function uint(values, number) {
  const value = values.get(number)?.findLast((item) => typeof item === "bigint");
  if (value === void 0) return 0;
  const count2 = Number(value);
  if (!Number.isSafeInteger(count2)) throw new Error("Antigravity protobuf value is out of range");
  return count2;
}
function readText(values, number, limit) {
  const encoded = firstBytes(values, number);
  if (!encoded?.length || encoded.length > limit) return null;
  return encoded.toString("utf8").trim();
}
function modelName(values, ...keys) {
  for (const key of keys) {
    const raw = readText(values, key, 96);
    const name = raw?.toLowerCase().replace(/^models\//, "").replace(/ \((high|medium|low|minimal|thinking|orchestrator)\)$/, "-$1").replaceAll(" ", "-");
    if (name && /^(?:gemini-(?:\d|pro|flash|default)[a-z0-9.-]*|(?:claude|gpt)-[a-z0-9][a-z0-9.-]*)$/.test(name)) {
      return name;
    }
  }
  return null;
}
function personalModelName(values, ...keys) {
  for (const key of keys) {
    const raw = readText(values, key, 96);
    const model = raw?.toLowerCase().replace(/^models\//, "").replace(/ \(([a-z0-9-]+)\)$/, "-$1").replaceAll(" ", "-");
    if (model && /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)?$/.test(model)) return model;
  }
  return null;
}
function timestamp(blob) {
  const values = fields(blob, [1, 2]);
  const seconds = uint(values, 1);
  const nanos = uint(values, 2);
  if (seconds <= 0 || nanos >= 1e9) return null;
  const millis = new Date(seconds * 1e3 + Math.floor(nanos / 1e6));
  return Number.isNaN(millis.getTime()) ? null : millis.toISOString();
}
function stepIndexes(values) {
  const indexes = [];
  for (const value of values.get(2) || []) {
    if (typeof value === "bigint") {
      indexes.push(Number(value));
    } else {
      const cursor = { offset: 0 };
      while (cursor.offset < value.length) indexes.push(Number(readVarint(value, cursor)));
    }
  }
  return [...new Set(indexes.filter(Number.isSafeInteger))];
}
function parseUsage(blob, personal = false) {
  if (!blob) return null;
  const values = fields(blob, [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]);
  const cacheWriteTokens = uint(values, 4);
  const cacheReadTokens = uint(values, 5);
  const inputTokens = uint(values, 2) + cacheReadTokens + cacheWriteTokens;
  const recordedOutput = uint(values, 3);
  const visibleOutput = uint(values, 10);
  const recordedReasoning = uint(values, 9);
  const reasoningTokens = personal && values.has(10) ? Math.max(recordedReasoning, recordedOutput - visibleOutput) : recordedReasoning;
  const outputTokens = Math.max(recordedOutput, visibleOutput + reasoningTokens);
  const totalTokens = inputTokens + outputTokens;
  if (totalTokens === 0) return null;
  if (!Number.isSafeInteger(totalTokens) || totalTokens > MAX_TOKEN_COUNT) {
    throw new Error("Antigravity token count is out of range");
  }
  const ids = /* @__PURE__ */ new Map();
  for (const [kind, number] of [["response", 11], ["provider", 12], ["message", 7]]) {
    const id = readText(values, number, 512);
    if (id && /^[!-~]+$/.test(id)) ids.set(kind, id);
  }
  return {
    ids,
    modelId: uint(values, 1),
    providerCode: uint(values, 6),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens,
    totalTokens
  };
}
function sameCounters(left, right) {
  return left.inputTokens === right.inputTokens && left.outputTokens === right.outputTokens && left.cacheReadTokens === right.cacheReadTokens && left.cacheWriteTokens === right.cacheWriteTokens && left.reasoningTokens === right.reasoningTokens && (!left.modelId || !right.modelId || left.modelId === right.modelId);
}
function parseAttempts(values, primaryField, retryField, personal) {
  const primary = parseUsage(firstBytes(values, primaryField), personal);
  const attempts = [{ usage: primary, ordinal: 0 }];
  let mirrorFound = false;
  for (const [index, retry] of (values.get(retryField) || []).entries()) {
    if (!Buffer.isBuffer(retry)) continue;
    const retryFields = fields(retry, [2]);
    const usage = parseUsage(firstBytes(retryFields, 2), personal);
    if (!usage) continue;
    if (!mirrorFound && primary && sameCounters(primary, usage) && [...usage.ids].every(([kind, id]) => primary.ids.get(kind) === id)) {
      mirrorFound = true;
      continue;
    }
    attempts.push({ usage, ordinal: index + 1 });
  }
  return attempts.filter((attempt) => attempt.usage);
}
function parseGeneration(idx, blob, personal) {
  const root = fields(blob, [1, 2]);
  const chatModel = firstBytes(root, 1);
  if (!chatModel) throw new Error("Antigravity generation metadata is missing a model record");
  const values = fields(chatModel, [3, 4, 9, 17, 19, 21]);
  const timing = fields(firstBytes(values, 9), [4]);
  return {
    idx,
    model: (personal ? personalModelName : modelName)(values, 19, 21),
    modelId: uint(values, 3),
    timestamp: timestamp(firstBytes(timing, 4)),
    linkedSteps: stepIndexes(root),
    attempts: parseAttempts(values, 4, 17, personal)
  };
}
function parseStep(idx, blob, personal) {
  const values = fields(blob, [1, 8, 9, 24, 28]);
  const attempts = parseAttempts(values, 9, 28, personal);
  const model = fields(firstBytes(values, 24), [1, 7, 8, 12]);
  return {
    idx,
    model: (personal ? personalModelName : modelName)(model, 12, 8),
    modelId: uint(model, 1),
    providerCode: uint(model, 7),
    timestamp: timestamp(firstBytes(values, 1)) || timestamp(firstBytes(values, 8)),
    attempts
  };
}
function providerName(model, providerCode) {
  if (model?.startsWith("gemini-")) return "Google";
  if (model?.startsWith("claude-")) return "Anthropic";
  if (model?.startsWith("gpt-")) return "OpenAI";
  return GOOGLE_PROVIDERS.has(providerCode) ? "Google" : null;
}
function indexedValue(index, key, value) {
  if (!index.has(key)) index.set(key, /* @__PURE__ */ new Set());
  index.get(key).add(value);
}
function idKey(kind, id) {
  return `${kind}:${id}`;
}
function identities(ids) {
  return [...ids].map(([kind, id]) => idKey(kind, id));
}
function matchingIds(left, right) {
  for (const kind of ["response", "provider"]) {
    if (left.has(kind) && right.has(kind)) return left.get(kind) === right.get(kind);
  }
  return Boolean(left.get("message")) && left.get("message") === right.get("message");
}
function matchingAttempt(left, right, linked) {
  if (!matchingIds(left.ids, right.ids)) return false;
  return ["response", "provider"].some((kind) => left.ids.has(kind) && right.ids.has(kind)) || linked && sameCounters(left, right);
}
function conflictingProviderIds(left, right) {
  for (const kind of ["response", "provider"]) {
    if (left.has(kind) && right.has(kind)) return left.get(kind) !== right.get(kind);
  }
  return false;
}
function isIndexMirror(left, right) {
  const conflicting = [...left.ids].some(([kind, id]) => right.ids.has(kind) && right.ids.get(kind) !== id);
  return !conflicting && sameCounters(left, right);
}
function makeCall({
  row,
  usage,
  models,
  startedAt,
  timestampRank,
  ids,
  location,
  generation,
  relatedModel,
  personal,
  ordinal
}) {
  const modelId2 = usage.modelId || row.modelId;
  const explicitModel = !modelId2 || !row.modelId || modelId2 === row.modelId ? row.model : null;
  const namedModel = explicitModel || relatedModel || models.get(modelId2) || LEGACY_MODELS.get(modelId2);
  const provider = providerName(namedModel, usage.providerCode || row.providerCode);
  const model = namedModel || (modelId2 && (provider || personal) ? `antigravity-model-${modelId2}` : null);
  return {
    ids,
    location,
    generation,
    timestampRank,
    modelRank: explicitModel ? 3 : namedModel ? 2 : model ? 1 : 0,
    model,
    provider,
    startedAt,
    ...personal ? { modelId: modelId2, ordinal } : {},
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    reasoningTokens: usage.reasoningTokens,
    totalTokens: usage.totalTokens
  };
}
function earliestTimestamp(timestamps) {
  return timestamps.filter(Boolean).sort()[0] || null;
}
function callsFromRows(generations, steps, conversationKey, personal = false) {
  const stepCalls = /* @__PURE__ */ new Map();
  const stepIds = /* @__PURE__ */ new Map();
  const stepTimes = /* @__PURE__ */ new Map();
  const models = /* @__PURE__ */ new Map();
  for (const row of [...generations, ...steps]) {
    if (row.model && row.modelId && !models.has(row.modelId)) models.set(row.modelId, row.model);
  }
  for (const row of steps) {
    if (row.timestamp) stepTimes.set(row.idx, row.timestamp);
    for (const attempt of row.attempts) {
      const record = { row, ...attempt };
      indexedValue(stepCalls, row.idx, record);
      for (const id of identities(attempt.usage.ids)) indexedValue(stepIds, id, record);
    }
  }
  const matchedSteps = /* @__PURE__ */ new Set();
  const calls = [];
  for (const row of generations) {
    const linkedSteps = personal && !row.linkedSteps.length ? [row.idx] : row.linkedSteps;
    const linked = linkedSteps.flatMap((index) => [...stepCalls.get(index) || []]);
    const linkedTime = earliestTimestamp(linkedSteps.map((idx) => stepTimes.get(idx)));
    for (const { usage, ordinal } of row.attempts) {
      const related = new Set(
        identities(usage.ids).flatMap((id) => [...stepIds.get(id) || []]).filter((step) => matchingAttempt(usage, step.usage, linkedSteps.includes(step.row.idx)))
      );
      for (const step of linked) {
        if (step.ordinal === ordinal && isIndexMirror(usage, step.usage)) related.add(step);
      }
      const ids = new Map(usage.ids);
      const matched = [];
      for (const step of related) {
        if (conflictingProviderIds(ids, step.usage.ids)) continue;
        matched.push(step);
        matchedSteps.add(step);
        for (const [kind, id] of step.usage.ids) if (!ids.has(kind)) ids.set(kind, id);
      }
      const matchTime = earliestTimestamp(matched.map(({ row: step }) => step.timestamp));
      const startedAt = row.timestamp || matchTime || linkedTime;
      const location = ordinal === 0 && linkedSteps.length ? `step:${conversationKey}:${linkedSteps.reduce((min, idx) => Math.min(min, idx))}:0` : `generation:${conversationKey}:${row.idx}:${ordinal}`;
      const relatedModel = matched.find(({ row: step }) => step.model && (personal ? !usage.modelId || !step.modelId || step.modelId === usage.modelId : step.modelId && step.modelId === usage.modelId))?.row.model;
      const measuredUsage = personal ? matched.reduce((best, step) => step.usage.totalTokens > best.totalTokens ? step.usage : best, usage) : usage;
      calls.push(makeCall({
        row,
        usage: measuredUsage,
        models,
        startedAt,
        ids,
        location,
        generation: true,
        relatedModel,
        personal,
        ordinal,
        timestampRank: row.timestamp ? 3 : matchTime ? 2 : linkedTime ? 1 : 0
      }));
    }
  }
  for (const attempts of stepCalls.values()) {
    for (const step of attempts) {
      if (matchedSteps.has(step)) continue;
      const { row, usage, ordinal } = step;
      calls.push(makeCall({
        row,
        usage,
        models,
        startedAt: row.timestamp,
        ids: usage.ids,
        personal,
        ordinal,
        location: `step:${conversationKey}:${row.idx}:${ordinal}`,
        generation: false,
        timestampRank: row.timestamp ? 2 : 0
      }));
    }
  }
  return calls;
}
function compareCalls(left, right) {
  return right.ids.size - left.ids.size || Number(right.generation) - Number(left.generation) || right.timestampRank - left.timestampRank || right.modelRank - left.modelRank || right.totalTokens - left.totalTokens || left.location.localeCompare(right.location) || (left.file?.localeCompare(right.file) ?? 0);
}
function canMergeCall(group, call, personal) {
  if (group.model.provider && call.provider && group.model.provider !== call.provider) return false;
  if (group.ids.has("response") && call.ids.has("response")) {
    return group.ids.get("response") === call.ids.get("response");
  }
  if (group.ids.has("provider") && call.ids.has("provider")) {
    return group.ids.get("provider") === call.ids.get("provider");
  }
  if (personal && !group.files.has(call.file) && group.counts.ordinal === call.ordinal && call.startedAt && group.time.startedAt === call.startedAt && matchingIds(group.ids, call.ids) && sameCounters(group.counts, call)) return true;
  return group.locations.has(call.location) && sameCounters(group.counts, call) && (group.ids.size === 0 || call.ids.size === 0 || matchingIds(group.ids, call.ids));
}
function groupCalls(calls, personal = false) {
  const index = /* @__PURE__ */ new Map();
  const groups = [];
  for (const call of calls.sort(compareCalls)) {
    const keys = [...identities(call.ids), call.location];
    const candidates = new Set(keys.flatMap((key) => [...index.get(key) || []]));
    let group = [...candidates].find((candidate) => canMergeCall(candidate, call, personal));
    if (!group) {
      group = { ids: /* @__PURE__ */ new Map(), locations: /* @__PURE__ */ new Set(), counts: call, time: call, model: call };
      if (personal) group.files = /* @__PURE__ */ new Set();
      groups.push(group);
    }
    if (personal) group.files.add(call.file);
    for (const [kind, id] of call.ids) if (!group.ids.has(kind)) group.ids.set(kind, id);
    group.locations.add(call.location);
    for (const key of keys) indexedValue(index, key, group);
    const current = group.counts;
    const betterCounts = personal ? call.totalTokens > current.totalTokens : call.generation && !current.generation || call.generation === current.generation && call.totalTokens > current.totalTokens;
    if (betterCounts) {
      group.counts = call;
    }
    const timing = group.time;
    if (call.timestampRank > timing.timestampRank || call.timestampRank === timing.timestampRank && call.startedAt < timing.startedAt) {
      group.time = call;
    }
    const modelAttribute = personal ? "model" : "provider";
    if (call[modelAttribute] && (!group.model[modelAttribute] || call.modelRank > group.model.modelRank)) {
      group.model = call;
    }
  }
  return groups;
}
function usageStartTime(since, endTime) {
  if (since === void 0) return endTime - ANTIGRAVITY_RETENTION_DAYS * 864e5;
  const match = typeof since === "string" && /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.exec(since);
  const time = match ? Date.parse(since) : NaN;
  if (!Number.isFinite(time) || (/* @__PURE__ */ new Date(match[1] + "Z")).toISOString().slice(0, 19) !== match[1]) {
    throw new RangeError("Antigravity since must be a valid ISO timestamp with a time zone");
  }
  return time;
}
function deduplicateCalls(calls, startTime, endTime) {
  const events = [];
  let unattributedCalls = 0;
  let excludedCalls = 0;
  for (const group of groupCalls(calls)) {
    const startedAt = group.time.startedAt;
    const time = Date.parse(startedAt);
    if (Number.isFinite(time) && time < startTime) continue;
    const { model, provider } = group.model;
    if (provider === "Anthropic" || provider === "OpenAI") {
      excludedCalls += 1;
      continue;
    }
    const responseId = group.ids.get("response");
    if (!startedAt || !model?.startsWith("gemini-") || provider !== "Google" || !responseId || time > endTime) {
      unattributedCalls += 1;
      continue;
    }
    const digest2 = createHash("sha256").update(`antigravity
response:${responseId}`).digest("hex");
    const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens, totalTokens } = group.counts;
    events.push({
      eventId: `agy-${digest2}`,
      source: ANTIGRAVITY_SOURCE,
      provider,
      model,
      startedAt,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      reasoningTokens,
      totalTokens
    });
  }
  events.sort((left, right) => left.startedAt.localeCompare(right.startedAt) || left.eventId.localeCompare(right.eventId));
  return { events, unattributedCalls, excludedCalls };
}
function* executableCandidates(name, directories2) {
  const paths = new Set(directories2.filter(Boolean).map((directory) => path.resolve(directory, name)));
  for (const candidate of paths) {
    try {
      accessSync(candidate, constants.X_OK);
      yield candidate;
    } catch {
    }
  }
}
function cliName(name) {
  return process.platform === "win32" ? `${name}.exe` : name;
}
function cliCandidates(name, directories2 = []) {
  return executableCandidates(cliName(name), [
    ...directories2,
    ...(process.env.PATH || "").split(path.delimiter)
  ]);
}
async function sqliteRuntime({ sqliteOnly = false, nativeOnly = false } = {}) {
  if (!sqliteOnly) {
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const database = new DatabaseSync(":memory:");
      try {
        const [row] = database.prepare("SELECT 1 AS ok").iterate();
        if (row?.ok === 1) {
          return { mode: "node:sqlite", DatabaseSync };
        }
      } finally {
        database.close();
      }
    } catch {
    }
  }
  if (!nativeOnly) {
    const configured = process.env.TOKEN_USAGE_SQLITE_PATH;
    const preferred = configured && path.isAbsolute(configured) && path.basename(configured).toLowerCase() === cliName("sqlite3") ? path.dirname(configured) : null;
    for (const sqlite of cliCandidates("sqlite3", [preferred, path.dirname(process.execPath)])) {
      const probe = spawnSync(sqlite, ["-init", devNull, "-batch", "-readonly", ":memory:", "SELECT 1;"], {
        encoding: "utf8",
        timeout: 2e3,
        windowsHide: true
      });
      if (probe.status === 0 && probe.stdout?.trim() === "1") return { mode: "sqlite3", sqlite };
    }
  }
  return { mode: null };
}
async function antigravitySqliteRuntime(options) {
  const runtime = await sqliteRuntime(options);
  return { mode: runtime.mode, executable: runtime.sqlite ?? null };
}
function usageQuery(withGeneration, withSteps, text = false) {
  const maxBytes = text ? MAX_SQLITE_CLI_METADATA_BYTES : MAX_METADATA_BYTES;
  const project = (column) => {
    const projection = text ? `hex(${column})` : column;
    return `CASE WHEN typeof(${column})='blob' AND length(${column})=0 THEN '-' WHEN typeof(${column})='blob' AND length(${column})<=${maxBytes} THEN ${projection} END`;
  };
  const index = "CASE WHEN typeof(idx)='integer' THEN idx END AS idx";
  const generation = `SELECT 0 AS kind, ${index}, ${project("data")} AS blob FROM gen_metadata`;
  const steps = `SELECT 1 AS kind, ${index}, ${project("metadata")} AS blob FROM steps WHERE metadata IS NOT NULL`;
  return `${[withGeneration && generation, withSteps && steps].filter(Boolean).join(" UNION ALL ")} ORDER BY kind, idx;`;
}
var USAGE_TABLE_QUERY = "SELECT lower(name) AS name FROM sqlite_master WHERE type='table' AND name COLLATE NOCASE IN ('gen_metadata','steps');";
var SQLITE_READ_PRAGMAS = "PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;";
function queryNative(runtime, filePath, visit) {
  const database = new runtime.DatabaseSync(filePath, { readOnly: true });
  try {
    database.exec(`${SQLITE_READ_PRAGMAS} PRAGMA busy_timeout=1500; BEGIN;`);
    const tables = new Set(database.prepare(USAGE_TABLE_QUERY).all().map(({ name }) => name));
    if (!tables.size) return false;
    const query = usageQuery(tables.has("gen_metadata"), tables.has("steps"));
    for (const row of database.prepare(query).iterate()) visit(row);
    return true;
  } finally {
    database.close();
  }
}
function sqliteCliQuery(runtime, filePath, query) {
  const result = spawnSync(runtime.sqlite, [
    "-init",
    devNull,
    "-batch",
    "-bail",
    "-readonly",
    "-noheader",
    "-separator",
    "	",
    filePath,
    `${SQLITE_READ_PRAGMAS} ${query}`
  ], { encoding: "utf8", timeout: 8e3, maxBuffer: 128 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0) throw new Error("Antigravity SQLite metadata query failed");
  return result.stdout;
}
function queryCli(runtime, filePath, visit) {
  const tables = new Set(sqliteCliQuery(runtime, filePath, USAGE_TABLE_QUERY).trim().split(/\r?\n/));
  const hasGeneration = tables.has("gen_metadata");
  const hasSteps = tables.has("steps");
  if (!hasGeneration && !hasSteps) return false;
  const query = usageQuery(hasGeneration, hasSteps, true);
  for (const line of sqliteCliQuery(runtime, filePath, query).split(/\r?\n/)) {
    if (!line) continue;
    const [kind, idx, blob] = line.split("	");
    visit({ kind: Number(kind), idx: /^-?\d+$/.test(idx) ? Number(idx) : NaN, blob });
  }
  return true;
}
var PROFILE_ID = /^[a-f0-9]{64}$/;
var SQLITE_FILE = /\.(?:db|sqlite3?)$/i;
var LEGACY_CONVERSATION_FILE = /\.(?:pb|jsonl?)(?:\.gz)?$/i;
var SQLITE_WAL_FILE = /\.(?:db|sqlite3?)-wal$/i;
function t3AntigravityBase(homeDir) {
  return path.join(homeDir, ".t3", "userdata", "providers", "antigravity");
}
function t3AntigravityDirectory(homeDir, profileId) {
  if (!PROFILE_ID.test(profileId || "")) throw new Error("T3 Antigravity \u5B9E\u4F8B\u6807\u8BC6\u65E0\u6548");
  return path.join(t3AntigravityBase(homeDir), profileId);
}
function emptyConversations(errors = 0) {
  return { found: false, files: [], unsupported: [], errors };
}
function isWithinDirectory(directory, base) {
  const relative = path.relative(base, directory);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
function isSameOrWithinDirectory(directory, base) {
  return directory === base || isWithinDirectory(directory, base);
}
function overlapsAnyDirectory(target, bases) {
  return bases.some(
    (base) => Boolean(base) && (isSameOrWithinDirectory(target, base) || isWithinDirectory(base, target))
  );
}
async function existingRealpath(target) {
  try {
    return await realpath(target);
  } catch {
    return null;
  }
}
function standardStoragePaths(homeDir) {
  const gemini2 = path.join(homeDir, ".gemini");
  return [
    ["desktop", gemini2, "antigravity"],
    ["desktop", gemini2, "antigravity-ide"],
    ["desktop", path.join(homeDir, ".config"), "antigravity"],
    ["cli", gemini2, "antigravity-cli"],
    ["cli", gemini2, "antigravity-acp"]
  ];
}
async function t3ProfileIds(homeDir) {
  try {
    const entries = await readdir(t3AntigravityBase(homeDir), { withFileTypes: true });
    return entries.filter((entry) => PROFILE_ID.test(entry.name)).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}
async function forbiddenRelocationBases(homeDir, { excludeProfileId = null, excludeStandard = false } = {}) {
  const candidates = [t3AntigravityBase(homeDir)];
  const backupPath = path.join(homeDir, ".gemini", "antigravity-backup");
  if (excludeStandard) {
    candidates.push(backupPath);
  } else {
    candidates.push(
      path.join(homeDir, ".gemini"),
      path.join(homeDir, ".config", "antigravity"),
      backupPath,
      ...standardStoragePaths(homeDir).map(([, base, storage]) => path.join(base, storage))
    );
  }
  for (const id of await t3ProfileIds(homeDir)) {
    if (excludeProfileId && id === excludeProfileId) continue;
    candidates.push(path.join(t3AntigravityBase(homeDir), id, "antigravity-acp"));
  }
  const resolved = await Promise.all(candidates.map(existingRealpath));
  return [...new Set(resolved.filter(Boolean))];
}
async function inspectConversations(base, storage, { allowRelocatedStorage = false, getForbiddenBases = null } = {}) {
  const inventory = emptyConversations();
  let root;
  let rootExists = false;
  try {
    const realBase = await realpath(base);
    const storagePath = path.join(realBase, storage);
    let realStorage;
    try {
      const storageStat = await lstat(storagePath);
      rootExists = true;
      if (storageStat.isSymbolicLink()) {
        if (!allowRelocatedStorage) return emptyConversations(1);
        realStorage = await realpath(storagePath);
        if (!(await lstat(realStorage)).isDirectory() || path.dirname(realStorage) === realStorage) {
          return emptyConversations(1);
        }
        if (isSameOrWithinDirectory(realBase, realStorage)) return emptyConversations(1);
        if (!isWithinDirectory(realStorage, realBase)) {
          const forbiddenBases = getForbiddenBases ? await getForbiddenBases() : [];
          if (overlapsAnyDirectory(realStorage, forbiddenBases)) return emptyConversations(1);
        }
      } else if (storageStat.isDirectory()) {
        realStorage = await realpath(storagePath);
        if (!isWithinDirectory(realStorage, realBase)) return emptyConversations(1);
      } else {
        return emptyConversations(1);
      }
    } catch (error) {
      return emptyConversations(Number(rootExists || error.code !== "ENOENT"));
    }
    rootExists = false;
    const designated = path.join(realStorage, "conversations");
    try {
      const designatedStat = await lstat(designated);
      rootExists = true;
      if (designatedStat.isSymbolicLink() || !designatedStat.isDirectory()) return emptyConversations(1);
      root = await realpath(designated);
      if (!isWithinDirectory(root, realStorage)) return emptyConversations(1);
    } catch (error) {
      return emptyConversations(Number(rootExists || error.code !== "ENOENT"));
    }
  } catch (error) {
    return emptyConversations(Number(error.code !== "ENOENT"));
  }
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
      inventory.found = true;
    } catch {
      inventory.errors += 1;
      continue;
    }
    const databaseNames = new Set(entries.filter((entry) => entry.isFile() && SQLITE_FILE.test(entry.name)).map((entry) => entry.name));
    for (const entry of entries) {
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(filePath);
      } else if (entry.isSymbolicLink()) {
        inventory.errors += 1;
      } else if (entry.isFile()) {
        if (databaseNames.has(entry.name)) inventory.files.push(filePath);
        else if (LEGACY_CONVERSATION_FILE.test(entry.name)) inventory.unsupported.push(filePath);
        else if (SQLITE_WAL_FILE.test(entry.name) && !databaseNames.has(entry.name.replace(/-wal$/i, ""))) inventory.unsupported.push(filePath);
      }
    }
  }
  return inventory;
}
function hasConversations({ files, unsupported }) {
  return files.length > 0 || unsupported.length > 0;
}
async function inspectT3Profile(homeDir, profileId) {
  const directory = t3AntigravityDirectory(homeDir, profileId);
  try {
    if (!(await lstat(directory)).isDirectory()) return emptyConversations(1);
  } catch (error) {
    return emptyConversations(Number(error.code !== "ENOENT"));
  }
  return inspectConversations(directory, "antigravity-acp", {
    allowRelocatedStorage: true,
    getForbiddenBases: () => forbiddenRelocationBases(homeDir, { excludeProfileId: profileId })
  });
}
async function discoverT3Profiles(homeDir) {
  let entries;
  try {
    entries = await readdir(t3AntigravityBase(homeDir), { withFileTypes: true });
  } catch (error) {
    return { profiles: [], errors: Number(error.code !== "ENOENT") };
  }
  const profileIds = entries.filter((entry) => PROFILE_ID.test(entry.name)).map((entry) => entry.name).sort();
  const profiles = [];
  let errors = 0;
  for (const id of profileIds) {
    const inventory = await inspectT3Profile(homeDir, id);
    errors += inventory.errors;
    if (hasConversations(inventory)) profiles.push({ id, inventory });
  }
  return { profiles, errors };
}
async function listAntigravityT3Profiles(homeDir) {
  const { profiles } = await discoverT3Profiles(homeDir);
  return profiles.map(({ id }) => id);
}
async function selectedLoginEmail(homeDir, selected, scope) {
  try {
    let profileId = selected;
    const sources = [];
    if (!profileId && scope !== "default") {
      const selection = await antigravitySourceSelection(homeDir);
      if (selection?.required) return null;
      if (!selection?.hasDefault && selection?.profiles?.length === 1) profileId = selection.profiles[0];
    }
    if (profileId) {
      sources.push(t3QuotaSource(t3AntigravityDirectory(homeDir, profileId)));
    } else {
      const active = [];
      for (const [, base, storage] of standardStoragePaths(homeDir)) {
        const directory = path.join(base, storage);
        if (lstatSync(path.join(directory, "conversations"), { throwIfNoEntry: false })) active.push(directory);
      }
      if (!active.length || lstatSync(
        path.join(homeDir, ".gemini", "antigravity-unified-session"),
        { throwIfNoEntry: false }
      )) return null;
      const name = "antigravity-oauth-token";
      for (const directory of active) {
        if (await realpath(directory) !== path.join(await realpath(homeDir), path.relative(homeDir, directory))) return null;
        if ([name + "-unified", name + "-unified-session"].some((file) => lstatSync(path.join(directory, file), { throwIfNoEntry: false }))) return null;
        sources.push({ directory, name });
      }
    }
    const emails = /* @__PURE__ */ new Set();
    for (const source of sources) {
      if (!source) return null;
      const file = path.join(source.directory, source.name);
      const stat4 = await lstat(file);
      if (!stat4.isFile() || stat4.size > 65536) return null;
      const email = JSON.parse(readFileSync(file, "utf8")).id_token_email;
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) return null;
      emails.add(email.trim().toLowerCase());
    }
    return emails.size === 1 ? emails.values().next().value : null;
  } catch {
    return null;
  }
}
async function compareFamilyLogin(homeDir, selected, scope, binding) {
  const email = await selectedLoginEmail(homeDir, selected, scope);
  if (!email) return "unavailable";
  const value = createHash("sha256").update(binding.bindingId + "\n" + email).digest("hex");
  return value === binding.expectedDigest ? "matched" : "mismatch";
}
async function matchFamilyRoster(homeDir, selected, scope, offer) {
  if (typeof offer?.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(offer.id) || typeof offer.salt !== "string" || !/^[a-f0-9]{64}$/.test(offer.salt) || !Array.isArray(offer.choices) || !offer.choices.length || offer.choices.length > 6 || new Set(offer.choices).size !== offer.choices.length || !offer.choices.every((item) => typeof item === "string" && /^[a-f0-9]{64}$/.test(item))) return null;
  const email = await selectedLoginEmail(homeDir, selected, scope);
  if (!email) return { state: "unavailable" };
  const digest2 = (kind) => createHash("sha256").update(kind + "\n" + offer.salt + "\n" + email).digest("hex");
  if (!offer.choices.includes(digest2("candidate"))) return { state: "outside" };
  return { state: "matched", reply: { id: offer.id, proof: digest2("confirm") } };
}
function matchesLogin(bytes, digest2) {
  const email = JSON.parse(bytes.toString("utf8")).id_token_email;
  return typeof email === "string" && email.trim().length > 0 && createHash("sha256").update(email.trim().toLowerCase()).digest("hex") === digest2;
}
async function verifyCombinedLogin(homeDir, profileId, digest2) {
  const rejected = new Error("Antigravity account or source verification failed. Upload blocked.");
  try {
    if (!PROFILE_ID.test(digest2 || "")) throw rejected;
    const profile = path.join(t3AntigravityDirectory(homeDir, profileId), "antigravity-acp");
    const cli = path.join(homeDir, ".gemini", "antigravity-cli");
    const marker = path.join(homeDir, ".gemini", "antigravity-unified-session");
    const token = path.join(profile, "antigravity-oauth-token");
    if (await realpath(profile) !== profile || await realpath(cli) !== cli || !(await lstat(marker)).isFile() || !(await lstat(token)).isFile() || t3QuotaSource(path.dirname(profile))?.name !== "antigravity-oauth-token" || !matchesLogin(readFileSync(token), digest2)) throw rejected;
    for (const name of ["antigravity-oauth-token", "antigravity-oauth-token-unified"]) {
      if (lstatSync(path.join(cli, name), { throwIfNoEntry: false })) throw rejected;
    }
    const result = spawnSync(
      "/usr/bin/secret-tool",
      ["lookup", "service", "gemini", "username", "antigravity-unified"],
      { timeout: 5e3, maxBuffer: 65536, stdio: ["ignore", "pipe", "ignore"] }
    );
    if (result.status !== 0 || !matchesLogin(result.stdout, digest2)) throw rejected;
  } catch {
    throw rejected;
  }
}
async function discoverCombined(homeDir, profileId) {
  const profile = t3AntigravityDirectory(homeDir, profileId);
  const [t3, cli] = await Promise.all([
    inspectConversations(profile, "antigravity-acp"),
    inspectConversations(path.join(homeDir, ".gemini"), "antigravity-cli")
  ]);
  if (!t3.files.length || !cli.files.length || t3.errors || cli.errors) {
    throw new Error("Both Antigravity sources must be readable.");
  }
  return {
    roots: { t3: true, cli: true },
    files: [.../* @__PURE__ */ new Set([...t3.files, ...cli.files])],
    unsupported: [...t3.unsupported, ...cli.unsupported],
    errors: 0,
    scope: "t3+cli",
    t3Candidates: 1,
    profileRequired: false,
    sourceFiles: { t3: t3.files.length, cli: cli.files.length }
  };
}
async function discoverDatabases(homeDir, t3Profile, scope) {
  if (scope === "t3+cli") return discoverCombined(homeDir, t3Profile);
  const defaultOnly = scope === "default";
  if (t3Profile) {
    if (defaultOnly) throw new Error("Antigravity source selection is ambiguous");
    const inventory = await inspectT3Profile(homeDir, t3Profile);
    return {
      ...inventory,
      roots: { t3: inventory.found },
      scope: "t3",
      t3Candidates: Number(hasConversations(inventory)),
      profileRequired: false
    };
  }
  const gemini2 = path.join(homeDir, ".gemini");
  const locations = standardStoragePaths(homeDir);
  const standardForbidden = () => forbiddenRelocationBases(homeDir, { excludeStandard: true });
  const [inventories, backup, t3] = await Promise.all([
    Promise.all(locations.map(
      ([, base, storage]) => inspectConversations(base, storage, {
        allowRelocatedStorage: true,
        getForbiddenBases: standardForbidden
      })
    )),
    inspectConversations(gemini2, "antigravity-backup"),
    defaultOnly ? { profiles: [], errors: 0 } : discoverT3Profiles(homeDir)
  ]);
  const roots = { desktop: false, cli: false };
  const files = /* @__PURE__ */ new Set();
  const unsupported = new Set(backup.unsupported);
  let defaultErrors = 0;
  for (const [index, inventory] of inventories.entries()) {
    const scope2 = locations[index][0];
    roots[scope2] ||= inventory.found;
    defaultErrors += inventory.errors;
    for (const file of inventory.files) files.add(file);
    for (const file of inventory.unsupported) unsupported.add(file);
  }
  const defaultActive = inventories.some(hasConversations);
  for (const file of backup.files) {
    if (!files.has(file)) unsupported.add(file);
  }
  const { profiles } = t3;
  const t3Candidates = profiles.length;
  const profileRequired = t3Candidates > 1 || defaultActive && t3Candidates > 0;
  const selection = { hasDefault: defaultActive, profiles: profiles.map(({ id }) => id), required: profileRequired };
  if (!defaultActive && !defaultErrors && !t3.errors && t3Candidates === 1) {
    const { inventory } = profiles[0];
    return {
      ...inventory,
      roots: { t3: true },
      scope: "t3",
      t3Candidates,
      profileRequired,
      selection,
      unsupported: [.../* @__PURE__ */ new Set([...unsupported, ...inventory.unsupported])],
      errors: inventory.errors + backup.errors
    };
  }
  return {
    files: [...files],
    roots,
    unsupported: [...unsupported],
    scope: !defaultActive && (profileRequired || t3.errors || t3Candidates > 0) ? null : "default",
    errors: defaultErrors + backup.errors + t3.errors,
    t3Candidates,
    profileRequired,
    selection
  };
}
async function antigravitySourceSelection(homeDir) {
  const { selection } = await discoverDatabases(homeDir);
  return selection;
}
function scanState({
  profileRequired,
  files,
  sqlite,
  supportedFiles,
  failedFiles,
  unsupportedFiles,
  unsupportedSessions,
  invalidRows,
  unattributedCalls
}) {
  if (profileRequired) return "profile_required";
  if (files && !sqlite) return "sqlite_unavailable";
  if (failedFiles || invalidRows || unattributedCalls) return "partial";
  if (supportedFiles) return unsupportedFiles || unsupportedSessions ? "partial" : "complete";
  return unsupportedFiles || unsupportedSessions ? "unsupported" : "no_source";
}
function decodeUsageRow(row, personal = false) {
  if (row.blob === "-") return null;
  if (!row.blob || !Number.isSafeInteger(row.idx)) throw new Error("Invalid Antigravity metadata row");
  const blob = typeof row.blob === "string" ? Buffer.from(row.blob, "hex") : Buffer.from(row.blob.buffer, row.blob.byteOffset, row.blob.byteLength);
  return row.kind === 0 ? parseGeneration(row.idx, blob, personal) : parseStep(row.idx, blob, personal);
}
async function readAntigravityUsage({ homeDir, now, since, sqliteOnly = false, t3Profile, scope: requestedScope }) {
  const endTime = (now || /* @__PURE__ */ new Date()).getTime();
  if (!Number.isFinite(endTime)) throw new RangeError("Invalid Antigravity scan time");
  const startTime = usageStartTime(since, endTime);
  const discovery = await discoverDatabases(homeDir, t3Profile, requestedScope);
  const { files, roots, errors, unsupported, scope, t3Candidates, profileRequired } = discovery;
  const runtime = await sqliteRuntime({ sqliteOnly });
  const calls = [];
  let failedFiles = errors;
  let supportedFiles = 0;
  let unsupportedFiles = 0;
  let invalidRows = 0;
  const verifiedConversations = /* @__PURE__ */ new Set();
  if (runtime.mode) {
    const query = runtime.DatabaseSync ? queryNative : queryCli;
    for (const filePath of files.sort()) {
      const generations = [];
      const steps = [];
      try {
        const exists = query(runtime, filePath, (row) => {
          try {
            const metadata = decodeUsageRow(row);
            if (metadata) (row.kind === 0 ? generations : steps).push(metadata);
          } catch {
            invalidRows += 1;
          }
        });
        if (exists) {
          supportedFiles += 1;
          if (generations.length || steps.length) verifiedConversations.add(filePath.replace(SQLITE_FILE, ""));
        } else {
          unsupportedFiles += 1;
        }
      } catch {
        failedFiles += 1;
        continue;
      }
      const conversation = path.basename(filePath).replace(SQLITE_FILE, "");
      for (const call of callsFromRows(generations, steps, conversation)) calls.push(call);
    }
  }
  const { events, unattributedCalls, excludedCalls } = deduplicateCalls(calls, startTime, endTime);
  const coverage = {
    ...discovery.sourceFiles ? { sourceFiles: discovery.sourceFiles } : {},
    roots,
    sqlite: runtime.mode,
    scope,
    files: files.length,
    supportedFiles,
    failedFiles,
    unsupportedFiles,
    unsupportedSessions: unsupported.filter((filePath) => !LEGACY_CONVERSATION_FILE.test(filePath) || !verifiedConversations.has(filePath.replace(LEGACY_CONVERSATION_FILE, ""))).length,
    invalidRows,
    unattributedCalls,
    excludedCalls,
    t3Candidates
  };
  const state = scanState({ ...coverage, profileRequired });
  return { events, ...coverage, state, complete: state === "complete" };
}
var PERSONAL_DATABASE = /\.(?:db|sqlite3?)(?:\.(?:bak|backup|old))?$/i;
var CONVERSATION_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
var PERSONAL_ARCHIVE_AGE = 31 * 864e5;
function personalStem(file) {
  const stem = file.replace(PERSONAL_DATABASE, "");
  const name = path.basename(stem);
  return CONVERSATION_ID.test(name) ? path.join(path.dirname(stem), name.toLowerCase()) : stem;
}
var PERSONAL_STORAGE = /^antigravity(?:-(?:cli|ide|acp))?(?:[-_.](?:archive|backup|old|snapshot|\d{4})(?:[-_.].*)?)?$/i;
var CONVERSATION_STORAGE = /^(?:conversations|archived[-_]conversations)(?:[-_.].+)?$/i;
var ARCHIVE_STORAGE = /^(?:archive|backup)s?$/i;
async function discoverPersonalDatabases(home, failedSources) {
  const files = /* @__PURE__ */ new Map();
  const legacy = /* @__PURE__ */ new Map();
  const sidecars = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  const uid = process.getuid?.();
  async function resolve(candidate, source, directory) {
    let exists = false;
    try {
      let details = await lstat(candidate);
      exists = true;
      const linked = details.isSymbolicLink();
      const target = linked || directory ? await realpath(candidate) : candidate;
      if (linked) details = await lstat(target);
      if (linked && uid !== void 0 && details.uid !== uid || directory && (!details.isDirectory() || isSameOrWithinDirectory(home, target) || linked && isSameOrWithinDirectory(path.dirname(candidate), target)) || !directory && !details.isFile()) {
        failedSources.add(source);
        return null;
      }
      return target;
    } catch (error) {
      if (exists || error.code !== "ENOENT") failedSources.add(source);
      return null;
    }
  }
  async function entries(directory, source) {
    try {
      return await readdir(directory, { withFileTypes: true });
    } catch {
      failedSources.add(source);
      return [];
    }
  }
  async function scanConversations(candidate, source) {
    const pending = [candidate];
    while (pending.length) {
      const current = pending.pop();
      const directory = await resolve(current, source, true);
      if (!directory) {
        failedSources.add(source);
        continue;
      }
      if (visited.has(directory)) continue;
      visited.add(directory);
      const found = await entries(directory, source);
      for (const item of found) {
        const location = path.join(directory, item.name);
        if (item.isDirectory()) {
          pending.push(location);
        } else if (PERSONAL_DATABASE.test(item.name)) {
          const file = await resolve(location, source, false);
          if (!file || !PERSONAL_DATABASE.test(file)) failedSources.add(source);
          else if (!files.has(file)) files.set(file, source);
        } else if (LEGACY_CONVERSATION_FILE.test(item.name)) {
          legacy.set(location, source);
        } else if (SQLITE_WAL_FILE.test(item.name)) {
          sidecars.set(location, source);
        } else if (item.isSymbolicLink()) {
          try {
            if ((await stat(location)).isDirectory()) pending.push(location);
          } catch {
            failedSources.add(source);
          }
        }
      }
    }
  }
  async function scanStorage(directory, source) {
    const storage = await resolve(directory, source, true);
    if (!storage) {
      failedSources.add(source);
      return;
    }
    for (const item of await entries(storage, source)) {
      if (CONVERSATION_STORAGE.test(item.name) || ARCHIVE_STORAGE.test(item.name)) {
        const kind = item.name === "conversations" ? source : "archive";
        await scanConversations(path.join(storage, item.name), kind);
      }
    }
  }
  const desktopContainers = [
    [".gemini"],
    [".config"],
    ["Library", "Application Support"],
    ["AppData", "Roaming"],
    ["AppData", "Local"]
  ];
  for (const parts of desktopContainers) {
    const directory = await resolve(path.join(home, ...parts), "desktop", true);
    if (!directory) continue;
    for (const item of await entries(directory, "desktop")) {
      if (!PERSONAL_STORAGE.test(item.name)) continue;
      const source = /(?:archive|backup|old|snapshot|\d{4})/i.test(item.name) ? "archive" : /-(?:cli|acp)$/i.test(item.name) ? "cli" : "desktop";
      await scanStorage(path.join(directory, item.name), source);
    }
  }
  const t3 = await resolve(t3AntigravityBase(home), "t3", true);
  if (t3) {
    for (const item of await entries(t3, "t3")) {
      if (!item.isDirectory() && !item.isSymbolicLink()) continue;
      const profile = await resolve(path.join(t3, item.name), "t3", true);
      if (!profile) continue;
      await scanStorage(profile, "t3");
      for (const child of await entries(profile, "t3")) {
        if (!child.isDirectory() && !child.isSymbolicLink() || CONVERSATION_STORAGE.test(child.name) || ARCHIVE_STORAGE.test(child.name)) continue;
        await scanStorage(path.join(profile, child.name), "t3");
      }
    }
  }
  return { files, legacy, sidecars };
}
async function pendingLegacyArchive(runtime, file, database, now) {
  const cutoff = Number(now) - PERSONAL_ARCHIVE_AGE;
  const oldFile = (entry) => entry.isFile() && entry.size > 0 && entry.mtimeMs > 0 && entry.mtimeMs < cutoff;
  if (!oldFile(await lstat(file)) || !oldFile(await lstat(database))) return false;
  for (const suffix of ["-wal", "-journal"]) {
    try {
      const sidecar = await lstat(database + suffix);
      if (!sidecar.isFile() || sidecar.size) return false;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const sql = "SELECT NOT EXISTS(SELECT 1 FROM gen_metadata) AND NOT EXISTS(SELECT 1 FROM steps) AS empty;";
  if (!runtime.DatabaseSync) return sqliteCliQuery(runtime, database, sql).trim() === "1";
  const db = new runtime.DatabaseSync(database, { readOnly: true });
  try {
    db.exec(SQLITE_READ_PRAGMAS);
    return db.prepare(sql).get().empty === 1;
  } finally {
    db.close();
  }
}
async function readPersonalAntigravity({ homeDir, now = Date.now(), emit, onIssue }) {
  const failedSources = /* @__PURE__ */ new Set();
  function fail(source, reason) {
    failedSources.add(source);
    onIssue?.(source, reason);
  }
  let home;
  try {
    home = await realpath(homeDir);
  } catch (error) {
    if (error.code !== "ENOENT") fail("home", "discovery");
    return { files: 0, failedSources: [...failedSources] };
  }
  const { files, legacy, sidecars } = await discoverPersonalDatabases(home, failedSources);
  for (const source of failedSources) onIssue?.(source, "discovery");
  const calls = [];
  const verifiedFiles = /* @__PURE__ */ new Set();
  const verifiedConversations = /* @__PURE__ */ new Set();
  const emptyDatabases = /* @__PURE__ */ new Map();
  const measuredSources = /* @__PURE__ */ new Set();
  const runtime = files.size ? await sqliteRuntime() : null;
  let pendingArchives = 0;
  if (files.size) {
    if (!runtime.mode) fail("sqlite", "runtime");
    const query = runtime.DatabaseSync ? queryNative : queryCli;
    for (const [file, source] of files) {
      if (!runtime.mode) break;
      const generations = [];
      const steps = [];
      try {
        const supported = query(runtime, file, (row) => {
          try {
            const metadata = decodeUsageRow(row, true);
            if (metadata) (row.kind === 0 ? generations : steps).push(metadata);
          } catch {
            fail(source, "invalidRow");
          }
        });
        if (!supported) {
          if ((await lstat(file)).size > 0) fail(source, "unsupportedDatabase");
          continue;
        }
        const stem = personalStem(file);
        const conversation = path.basename(stem);
        const measured = callsFromRows(generations, steps, conversation, true);
        if (measured.some((call) => call.startedAt && Date.parse(call.startedAt) <= now)) {
          verifiedFiles.add(stem);
          verifiedConversations.add(conversation);
          measuredSources.add(source);
        } else if (source === "cli" && !generations.length && !steps.length && /\.db$/i.test(file)) {
          emptyDatabases.set(stem, file);
        }
        for (const call of measured) calls.push({ ...call, file, source });
      } catch {
        fail(source, "databaseRead");
      }
    }
  }
  for (const [file, source] of legacy) {
    const stem = personalStem(file.replace(LEGACY_CONVERSATION_FILE, ""));
    const name = path.basename(stem);
    if (verifiedFiles.has(stem) || CONVERSATION_ID.test(name) && verifiedConversations.has(name)) continue;
    if (source === "cli" && /\.pb$/i.test(file) && CONVERSATION_ID.test(name) && measuredSources.has(source) && emptyDatabases.has(stem)) {
      try {
        if (await pendingLegacyArchive(runtime, file, emptyDatabases.get(stem), now)) {
          pendingArchives++;
          onIssue?.(source, "pendingArchive");
          continue;
        }
      } catch {
        fail(source, "archiveCheck");
        continue;
      }
    }
    fail(source, "unverifiedLegacy");
  }
  for (const [file, source] of sidecars) {
    const database = file.replace(/-wal$/i, "");
    if (!files.has(database) && !await existingRealpath(database)) fail(source, "orphanWal");
  }
  for (const group of groupCalls(calls, true)) {
    const startedAt = group.time.startedAt;
    if (!startedAt) {
      fail(group.time.source, "missingTime");
      continue;
    }
    if (Date.parse(startedAt) > now) continue;
    const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens } = group.counts;
    emit({
      source: ANTIGRAVITY_SOURCE,
      model: group.model.model || "antigravity-unknown",
      startedAt,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      reasoningTokens
    });
  }
  return {
    files: files.size,
    failedSources: [...failedSources].sort(),
    ...pendingArchives ? { pendingArchives } : {}
  };
}
function agyExecutable(homeDir) {
  const directories2 = [path.join(homeDir, ".local", "bin")];
  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
    directories2.push(path.join(local, "agy", "bin"));
  }
  return cliCandidates("agy", directories2).next().value ?? null;
}
async function antigravityDoctor(homeDir, t3Profile, { scope } = {}) {
  const { events, ...coverage } = await readAntigravityUsage({ homeDir, t3Profile, scope });
  return { ...coverage, agy: Boolean(agyExecutable(homeDir)) };
}
function parseAntigravityQuota(value, observedAt = /* @__PURE__ */ new Date()) {
  if (value?.status !== "SUCCESS" || value?.command?.name !== "usage") return null;
  const groups = value?.command?.data?.groups;
  if (!Array.isArray(groups) || Number.isNaN(observedAt.getTime())) return null;
  const windows = /* @__PURE__ */ new Map();
  for (const group of groups) {
    const name = group?.name;
    if (typeof name !== "string" || !/\bgemini\b/i.test(name) || !/^[a-z0-9][a-z0-9 .()+&/-]{0,47}$/i.test(name) || !Array.isArray(group.buckets)) continue;
    for (const bucket of group.buckets) {
      const window = bucket?.window;
      const remainingFraction = bucket?.remaining_fraction;
      if (typeof window !== "string" || !/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(window) || typeof remainingFraction !== "number" || !Number.isFinite(remainingFraction) || remainingFraction < 0 || remainingFraction > 1) continue;
      let resetAt = null;
      const time = bucket.reset_time;
      if (time !== void 0 && time !== null && time !== "") {
        if (typeof time !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(time) || !Number.isFinite(Date.parse(time))) continue;
        if (Date.parse(time) > 0) resetAt = new Date(time).toISOString();
      }
      const key = `${name}
${window}`;
      if (!windows.has(key)) windows.set(key, { group: name, window, remainingFraction, resetAt });
    }
  }
  if (!windows.size || windows.size > 20) return null;
  return { observedAt: observedAt.toISOString(), windows: [...windows.values()] };
}
function t3QuotaSource(profile) {
  const regular = "antigravity-oauth-token";
  const unified = `${regular}-unified`;
  const session = `${unified}-session`;
  const unifiedLogin = ["", "1", "true", "on"].includes((process.env.AGY_UNIFIED_LOGIN ?? "").trim().toLowerCase());
  for (const directory of [
    path.join(profile, "antigravity-acp"),
    path.join(profile, "usage-home", ".gemini", "antigravity-cli")
  ]) {
    const stat4 = (name2) => lstatSync(path.join(directory, name2), { throwIfNoEntry: false });
    const useUnified = unifiedLogin && Boolean(stat4(session));
    const name = useUnified ? unified : regular;
    const source = stat4(name);
    if (source?.isFile()) return { directory, name, session: useUnified ? session : null };
    if (useUnified || source) return null;
  }
  return null;
}
async function readAntigravityQuota(homeDir, t3Profile, digest2) {
  const agy = agyExecutable(homeDir);
  if (!agy) return null;
  if (!t3Profile) return runQuotaProbe(agy, homeDir);
  const source = t3QuotaSource(t3AntigravityDirectory(homeDir, t3Profile));
  if (!source) return null;
  const usageHome = mkdtempSync(path.join(tmpdir(), "lexmet-agy-usage-"));
  try {
    chmodSync(usageHome, 448);
    const cli = path.join(usageHome, ".gemini", "antigravity-cli");
    mkdirSync(cli, { recursive: true, mode: 448 });
    const target = path.join(cli, source.name);
    copyFileSync(path.join(source.directory, source.name), target, constants.COPYFILE_EXCL);
    chmodSync(target, 384);
    if (digest2 && !matchesLogin(readFileSync(target), digest2)) return null;
    if (source.session) writeFileSync(path.join(cli, source.session), "", { mode: 384, flag: "wx" });
    return await runQuotaProbe(agy, usageHome, true);
  } finally {
    rmSync(usageHome, { recursive: true, force: true, maxRetries: 3 });
  }
}
function runQuotaProbe(agy, cwd, isolated = false) {
  let env;
  if (isolated) {
    env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (/^(?:GEMINI_.*|GOOGLE_API_KEY|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_CLOUD_.*|GOOGLE_GENAI_USE_VERTEXAI|GCLOUD_PROJECT|CLOUDSDK_CORE_PROJECT|AGY_ACP_.*)$/i.test(key)) {
        delete env[key];
      }
    }
    Object.assign(env, {
      HOME: cwd,
      USERPROFILE: cwd,
      SSH_CONNECTION: env.SSH_CONNECTION || "127.0.0.1 0 127.0.0.1 0",
      AGY_ACP_FORCE_FILE_STORAGE: "1",
      AGY_CLI_DISABLE_AUTO_UPDATE: "true"
    });
  }
  return new Promise((resolve) => {
    const args = isolated ? ["--log-file", devNull, "usage", "--json"] : ["usage", "--json"];
    const child = execFile(agy, args, {
      cwd,
      env,
      encoding: "utf8",
      timeout: 15e3,
      killSignal: "SIGKILL",
      maxBuffer: 256 * 1024,
      windowsHide: true
    }, (error, stdout) => {
      if (error) return resolve(null);
      try {
        resolve(parseAntigravityQuota(JSON.parse(stdout)));
      } catch {
        resolve(null);
      }
    });
    child.stdin.end();
  });
}

// src/native-json.mjs
import { createReadStream } from "node:fs";
import { lstat as lstat2, readFile, readdir as readdir2, realpath as realpath2, stat as stat2 } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join, normalize } from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";
var JSONL_SUFFIX = /\.jsonl(?:\.zst)?$/i;
var JSON_SUFFIX = /\.json$/i;
var MAX_RECORD_LENGTH = 8 * 1024 * 1024;
function tokenCount(...values) {
  for (const value of values) {
    const numeric = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    if (Number.isSafeInteger(numeric) && numeric >= 0) return numeric;
  }
  return void 0;
}
function modelName2(...values) {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const model = value.trim();
    if (/^[a-z0-9_][-a-z0-9_.:/@+~]{0,159}$/i.test(model)) return model;
  }
  return "unknown";
}
function identity(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Number.isSafeInteger(value)) return String(value);
  }
  return void 0;
}
function usageTime(value, now) {
  if (typeof value === "string" && /^\d{10,13}$/.test(value)) value = Number(value);
  const ms = typeof value === "number" ? value < 1e11 ? value * 1e3 : value : typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms) || ms <= 0 || ms > now || ms > 864e13) return null;
  return new Date(ms).toISOString();
}
function detailTokenCount(details, ...names) {
  for (const detail of Array.isArray(details) ? details : [details]) {
    const value = tokenCount(...names.map((name) => detail?.[name]));
    if (value !== void 0) return value;
  }
  return void 0;
}
function counts(input, output, read = 0, write = 0, reasoning = 0) {
  const inputTokens = Math.max(input ?? 0, read + write);
  const outputTokens = Math.max(output ?? 0, reasoning);
  const total = inputTokens + outputTokens;
  if (!Number.isSafeInteger(total) || total === 0) return null;
  return { inputTokens, outputTokens, cacheReadTokens: read, cacheWriteTokens: write, reasoningTokens: reasoning };
}
function gemini(entry) {
  if (!["gemini", "assistant", "model"].includes(entry.type ?? entry.role)) return null;
  const summary = entry.tokens;
  const usage = summary ?? entry.usageMetadata ?? entry.usage;
  if (!usage) return null;
  const cache = tokenCount(usage.cached, usage.cachedContentTokenCount, usage.cached_tokens) ?? 0;
  const input = Math.max(tokenCount(usage.input, usage.promptTokenCount, usage.input_tokens) ?? 0, cache);
  const output = tokenCount(usage.output, usage.candidatesTokenCount, usage.output_tokens) ?? 0;
  const reasoning = tokenCount(usage.thoughts, usage.thoughtsTokenCount, usage.reasoning_tokens) ?? 0;
  const tool = tokenCount(usage.tool, usage.toolUsePromptTokenCount) ?? 0;
  const total = tokenCount(usage.total, usage.totalTokenCount, usage.total_tokens);
  const combined = input + output;
  const thoughtsSeparate = total !== void 0 ? total !== combined && (total === combined + reasoning || total === combined + reasoning + tool) : !summary && usage.candidatesTokenCount !== void 0;
  const fullOutput = thoughtsSeparate ? output + reasoning : Math.max(output, reasoning);
  const fullInput = tool && total === input + fullOutput + tool ? input + tool : input;
  return {
    id: identity(entry.id, entry.messageId),
    model: modelName2(entry.model, entry.modelVersion),
    time: entry.timestamp ?? entry.createTime,
    tokens: counts(fullInput, fullOutput, cache, 0, reasoning)
  };
}
function workBuddy(entry) {
  const message = entry.message;
  const provider = entry.providerData;
  const role = entry.role ?? message?.role;
  const status2 = entry.status ?? message?.status ?? entry.state ?? message?.state;
  const completed = ["complete", "completed", "success"].includes(String(status2).toLowerCase()) || status2 == null && (entry.completedAt != null || entry.completed_at != null);
  if (entry.type !== "function_call" && !(entry.type === "message" && ["assistant", "assistant_message"].includes(role) && completed)) return null;
  const usage = provider?.usage ?? message?.usage;
  const raw = provider?.rawUsage;
  if (!usage && !raw) return null;
  const inputDetails = usage?.input_details ?? usage?.inputDetails ?? usage?.inputTokensDetails ?? raw?.prompt_tokens_details;
  const outputDetails = usage?.output_details ?? usage?.outputDetails ?? usage?.outputTokensDetails ?? raw?.completion_tokens_details;
  const cacheRead = detailTokenCount(inputDetails, "cached_tokens", "cachedTokens") ?? tokenCount(
    usage?.cachedInputTokens,
    usage?.cache_read_input_tokens,
    usage?.cacheReadInputTokens,
    raw?.prompt_cache_hit_tokens,
    raw?.cache_read_input_tokens
  ) ?? 0;
  const cacheWrite = tokenCount(
    usage?.cache_creation_input_tokens,
    usage?.cacheWriteInputTokens,
    raw?.cache_creation_input_tokens
  ) ?? 0;
  const cacheMiss = tokenCount(raw?.prompt_cache_miss_tokens);
  const input = cacheMiss !== void 0 && (cacheMiss > 0 || raw?.prompt_cache_hit_tokens != null) ? cacheMiss + cacheRead : tokenCount(usage?.inputTokens, usage?.input_tokens, raw?.prompt_tokens) ?? cacheRead + cacheWrite;
  const output = tokenCount(usage?.outputTokens, usage?.output_tokens, raw?.completion_tokens);
  const reasoning = detailTokenCount(outputDetails, "reasoning_tokens", "reasoningTokens") ?? tokenCount(
    usage?.reasoningOutputTokens,
    usage?.completion_thinking_tokens,
    usage?.reasoning_tokens,
    usage?.reasoningTokens,
    raw?.completion_thinking_tokens
  ) ?? 0;
  return {
    id: identity(entry.id, provider?.messageId, message?.id),
    model: modelName2(
      provider?.requestModelId,
      entry.requestModelName,
      provider?.requestModelName,
      provider?.model,
      message?.model
    ),
    time: entry.completedAt ?? entry.completed_at ?? entry.timestamp ?? entry.createdAt ?? entry.created_at ?? message?.createdAt,
    tokens: counts(input, output, cacheRead, cacheWrite, reasoning)
  };
}
function codeBuddy(entry) {
  const message = entry.message;
  const usage = message?.usage;
  if (!usage || (message.role ?? entry.role ?? entry.type) !== "assistant") return null;
  const read = tokenCount(usage.cache_read_input_tokens, usage.input_tokens_details?.cached_tokens) ?? 0;
  const write = tokenCount(usage.cache_creation_input_tokens) ?? (tokenCount(usage.cache_creation?.ephemeral_5m_input_tokens) ?? 0) + (tokenCount(usage.cache_creation?.ephemeral_1h_input_tokens) ?? 0);
  const input = tokenCount(usage.input_tokens, usage.prompt_tokens) ?? 0;
  const output = tokenCount(usage.output_tokens, usage.completion_tokens);
  const reasoning = tokenCount(
    usage.output_tokens_details?.reasoning_tokens,
    usage.completion_tokens_details?.reasoning_tokens,
    usage.reasoning_tokens
  );
  return {
    id: identity(message.id, entry.providerData?.messageId, entry.id),
    model: modelName2(message.model, entry.providerData?.requestModelId, entry.providerData?.model),
    time: entry.timestamp ?? message.timestamp ?? entry.createdAt,
    tokens: counts(usage.input_tokens_details?.cached_tokens != null || usage.prompt_tokens != null ? input : input + read + write, output, read, write, reasoning)
  };
}
function piFamily(entry) {
  const message = entry.message;
  const usage = message?.usage;
  if (entry.type !== "message" || message?.role !== "assistant" || !usage) return null;
  const inclusiveDetails = usage.input_tokens_details?.cached_tokens ?? usage.prompt_tokens_details?.cached_tokens;
  const read = tokenCount(
    usage.cacheRead,
    usage.cacheReadInputTokens,
    usage.cache_read,
    usage.cache_read_input_tokens,
    inclusiveDetails
  ) ?? 0;
  const write = tokenCount(
    usage.cacheWrite,
    usage.cacheCreation,
    usage.cacheCreationInputTokens,
    usage.cache_creation,
    usage.cache_write,
    usage.cache_creation_input_tokens,
    usage.cache_write_input_tokens
  ) ?? 0;
  const input = tokenCount(usage.input, usage.inputTokens, usage.input_tokens, usage.promptTokens, usage.prompt_tokens) ?? 0;
  const output = tokenCount(
    usage.output,
    usage.outputTokens,
    usage.output_tokens,
    usage.completionTokens,
    usage.completion_tokens
  );
  const reasoning = tokenCount(
    usage.reasoning,
    usage.reasoningTokens,
    usage.reasoning_tokens,
    usage.output_tokens_details?.reasoning_tokens,
    usage.completion_tokens_details?.reasoning_tokens
  );
  const inclusive = inclusiveDetails != null || usage.promptTokens != null || usage.prompt_tokens != null;
  return {
    id: identity(entry.id, message.id),
    parent: identity(entry.parentId),
    model: modelName2(message.model, entry.model),
    time: entry.timestamp ?? message.timestamp,
    tokens: counts(inclusive ? input : input + read + write, output, read, write, reasoning)
  };
}
function fromEnvironment(value, homeDir) {
  if (typeof value !== "string" || !value.trim()) return null;
  const directory = value.trim();
  if (directory === "~") return homeDir;
  if (/^~[\\/]/.test(directory)) return join(homeDir, directory.slice(2));
  return isAbsolute(directory) ? normalize(directory) : null;
}
async function directoryEntries(directory, fail) {
  try {
    return await readdir2(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code !== "ENOENT") fail();
    return [];
  }
}
async function subdirectories(directory, fail, select = () => true) {
  const entries = await directoryEntries(directory, fail);
  return entries.filter((entry) => (entry.isDirectory() || entry.isSymbolicLink()) && select(entry.name)).map((entry) => join(directory, entry.name));
}
async function piRoots(homeDir, fail) {
  const defaultAgent = join(homeDir, ".pi", "agent");
  const configuredAgent = fromEnvironment(process.env.PI_CODING_AGENT_DIR, homeDir);
  const configuredSessions = fromEnvironment(process.env.PI_CODING_AGENT_SESSION_DIR, homeDir);
  const roots = configuredSessions ? [configuredSessions] : [];
  for (const agent of new Set([defaultAgent, configuredAgent].filter(Boolean))) {
    if (agent.split(/[\\/]/).includes(".omp")) continue;
    roots.push(join(agent, "sessions"));
    try {
      const settings = JSON.parse(await readFile(join(agent, "settings.json"), "utf8"));
      const settingsDir = fromEnvironment(settings?.sessionDir, homeDir);
      if (settingsDir) roots.push(settingsDir);
    } catch (error) {
      if (error?.code !== "ENOENT") fail();
    }
  }
  return roots;
}
async function geminiRoots(homeDir, fail) {
  const profiles = await subdirectories(homeDir, fail, (name) => /^\.gemini-.+-home$/.test(name));
  const configuredHome = fromEnvironment(process.env.GEMINI_CLI_HOME, homeDir);
  const roots = [homeDir, configuredHome, ...profiles].filter(Boolean);
  const projects = [];
  for (const home of new Set(roots)) {
    projects.push(...await subdirectories(join(home, ".gemini", "tmp"), fail));
  }
  return projects.map((project) => join(project, "chats"));
}
async function openClawRoots(homeDir, fail) {
  const rootNames = [".openclaw", ".clawdbot", ".moltbot", ".moldbot"];
  const profiles = await subdirectories(homeDir, fail, (name) => /^\.openclaw-.+/.test(name));
  const configured = fromEnvironment(process.env.OPENCLAW_STATE_DIR, homeDir);
  const roots = [...rootNames.map((name) => join(homeDir, name)), ...profiles, configured].filter(Boolean);
  const agents = [];
  for (const root of new Set(roots)) {
    agents.push(...await subdirectories(join(root, "agents"), fail));
  }
  return agents.map((agent) => join(agent, "sessions"));
}
async function* transcriptFiles(roots, matches, fail) {
  const visited = /* @__PURE__ */ new Set();
  const pending = [...new Set(roots)].map((root) => [root, true]);
  while (pending.length) {
    const [file, optional] = pending.pop();
    let info;
    try {
      info = await lstat2(file);
    } catch (error) {
      if (!optional || error?.code !== "ENOENT") fail();
      continue;
    }
    try {
      if (info.isSymbolicLink()) info = await stat2(file);
      if (!info.isDirectory() && (optional || !info.isFile() || !matches(file))) {
        if (optional) fail();
        continue;
      }
      const key = info.ino ? `${info.dev}:${info.ino}` : await realpath2(file);
      if (visited.has(key)) continue;
      visited.add(key);
      if (info.isFile()) {
        yield { file, size: info.size };
        continue;
      }
      for (const entry of await readdir2(file, { withFileTypes: true })) {
        if (entry.isDirectory() || entry.isSymbolicLink() || entry.isFile() && matches(entry.name)) {
          pending.push([join(file, entry.name), false]);
        }
      }
    } catch {
      fail();
    }
  }
}
async function readLines(file, size, accept, fail) {
  if (size === 0) {
    if (file.toLowerCase().endsWith(".zst")) fail();
    return;
  }
  const stream = createReadStream(file, { end: size - 1 });
  const input = file.toLowerCase().endsWith(".zst") ? zlib.createZstdDecompress() : stream;
  const transfer = input === stream ? null : pipeline(stream, input).catch(() => fail());
  let partial = "";
  let discardLine = false;
  const acceptLine = (line) => {
    if (line.length > MAX_RECORD_LENGTH) {
      fail();
      return;
    }
    if (!line.trim()) return;
    let entry;
    try {
      entry = JSON.parse(line.trim());
    } catch {
      fail();
      return;
    }
    accept(entry);
  };
  try {
    for await (const chunk of input.setEncoding("utf8")) {
      const lines = (partial + chunk).split("\n");
      partial = lines.pop();
      if (discardLine && lines.length) {
        lines.shift();
        discardLine = false;
      }
      for (const line of lines) acceptLine(line);
      if (partial.length > MAX_RECORD_LENGTH) {
        discardLine = true;
        fail();
      }
      if (discardLine) partial = "";
    }
    if (!discardLine) acceptLine(partial);
  } finally {
    stream.destroy();
    input.destroy();
    await transfer;
  }
}
async function readNativeJson({ homeDir = homedir(), now = Date.now(), emit }) {
  const configuredCodeBuddy = fromEnvironment(process.env.CODEBUDDY_CONFIG_DIR, homeDir);
  const configuredCola = fromEnvironment(process.env.COLA_DATA_DIR, homeDir);
  const sources = [
    ["Gemini CLI", gemini, (fail) => geminiRoots(homeDir, fail)],
    ["WorkBuddy", workBuddy, () => [".workbuddy-ai", ".workbuddy", "Workbuddy"].map((name) => join(homeDir, name, "projects"))],
    ["CodeBuddy", codeBuddy, () => [join(homeDir, ".codebuddy"), configuredCodeBuddy].filter(Boolean).map((root) => join(root, "projects"))],
    ["OpenClaw", piFamily, (fail) => openClawRoots(homeDir, fail)],
    ["pi", piFamily, (fail) => piRoots(homeDir, fail)],
    ["Cola", piFamily, () => [join(homeDir, ".cola"), configuredCola].filter(Boolean).map((root) => join(root, "sessions"))]
  ];
  let files = 0;
  const failedSources = [];
  for (const [source, parse, roots] of sources) {
    let failed = false;
    const fail = () => {
      failed = true;
    };
    const unique = /* @__PURE__ */ new Map();
    const matches = (file) => JSONL_SUFFIX.test(file) || parse === gemini && JSON_SUFFIX.test(file);
    for await (const { file, size } of transcriptFiles(await roots(fail), matches, fail)) {
      let session;
      const occurrences = /* @__PURE__ */ new Map();
      const accept = (entry) => {
        if (!entry || typeof entry !== "object") return;
        if (entry.type === "session" || parse === gemini && !entry.type && !entry.role) {
          session ??= identity(entry.sessionId, entry.id);
        }
        const record = parse(entry);
        if (!record?.tokens) return;
        const startedAt = usageTime(record.time, now);
        if (!startedAt) return;
        const usage = { source, model: record.model, startedAt, ...record.tokens };
        const total = usage.inputTokens + usage.outputTokens;
        let key;
        if (record.id !== void 0) {
          const fields2 = parse === piFamily ? [record.id, record.parent, startedAt] : [record.id];
          key = JSON.stringify(fields2);
        } else {
          const sessionKey = identity(entry.sessionId, entry.session_id, session) ?? basename(file).replace(/\.(?:jsonl?|jsonl\.zst)$/i, "");
          const fingerprint = JSON.stringify([sessionKey, startedAt, usage.model, ...Object.values(record.tokens)]);
          const occurrence = (occurrences.get(fingerprint) ?? 0) + 1;
          occurrences.set(fingerprint, occurrence);
          key = JSON.stringify(["anonymous", fingerprint, occurrence]);
        }
        const current = unique.get(key);
        if (!current || total > current.inputTokens + current.outputTokens || total === current.inputTokens + current.outputTokens && current.model === "unknown" && usage.model !== "unknown") {
          unique.set(key, usage);
        }
      };
      files += 1;
      try {
        if (JSON_SUFFIX.test(file)) {
          const data = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, ""));
          const messages = data?.messages ?? data?.history;
          if (!Array.isArray(messages)) fail();
          else {
            session = identity(data.sessionId, data.id);
            for (const entry of messages) accept(entry);
          }
        } else {
          await readLines(file, size, accept, fail);
        }
      } catch {
        fail();
      }
    }
    if (failed) failedSources.push(source);
    for (const usage of unique.values()) emit(usage);
  }
  return { files, failedSources };
}

// src/native-sqlite.mjs
import { lstatSync as lstatSync2, readFileSync as readFileSync2, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir as homedir2 } from "node:os";
import path2 from "node:path";
import { createRequire } from "node:module";
import { StringDecoder } from "node:string_decoder";
import zlib2 from "node:zlib";
var DSH_FILENAME = /^session(?:\.v([1-9]\d*))?\.jsonl(\.zstd?)?$/;
var DSH_MAX_VERSION = 4;
var DSH_MAX_FILE_BYTES = 256 * 1024 * 1024;
var DSH_MAX_OUTPUT_BYTES = 512 * 1024 * 1024;
var MODEL_ID = /^[\p{L}\p{N}][\p{L}\p{N}_.:+-]*(?:\/[\p{L}\p{N}][\p{L}\p{N}_.:+-]*)*$/u;
var BILLING_FIELDS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens"];
function existingPath(filename, directory) {
  let stat4;
  try {
    stat4 = lstatSync2(filename);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (stat4.isSymbolicLink()) stat4 = statSync(filename);
  if (directory ? !stat4.isDirectory() : !stat4.isFile()) throw new Error("Unexpected log path type");
  return realpathSync(filename);
}
function directories(root) {
  return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() || entry.isSymbolicLink()).map((entry) => path2.join(root, entry.name)).filter((filename) => statSync(filename).isDirectory()).sort();
}
function dataRoots(homeDir, env) {
  const defaults = path2.join(homeDir, ".local", "share");
  const configured = env.XDG_DATA_HOME?.trim();
  return [path2.isAbsolute(configured || "") ? configured : defaults, defaults];
}
function count(value) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}
function isoTime(value) {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) value = Number(value);
  if (typeof value === "number" && value > 0 && value < 1e12) value *= 1e3;
  if (typeof value !== "string" && !(typeof value === "number" && value > 0)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
function modelId(value) {
  if (typeof value === "string" && value.length <= 150 && MODEL_ID.test(value) && !/^[a-z]:\//i.test(value)) {
    return value;
  }
  return "unknown";
}
function event({ model, timestamp: timestamp2, input, output, cacheRead, cacheWrite, reasoning, reasoningInOutput = false }) {
  const startedAt = isoTime(timestamp2);
  const cacheReadTokens = count(cacheRead);
  const cacheWriteTokens = count(cacheWrite);
  const inputTokens = count(input) + cacheReadTokens + cacheWriteTokens;
  const measuredOutput = count(output);
  const reasoningTokens = reasoningInOutput ? Math.min(measuredOutput, count(reasoning)) : count(reasoning);
  const outputTokens = measuredOutput + (reasoningInOutput ? 0 : reasoningTokens);
  const total = inputTokens + outputTokens;
  if (!Number.isSafeInteger(total)) throw new Error("Usage exceeds safe integer range");
  if (total === 0) return null;
  if (!startedAt) throw new Error("Usage lacks a valid timestamp");
  return { model: modelId(model), startedAt, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}
function storeRecord(records, sessionId, messageId, usage) {
  if (!usage) return;
  const key = sessionId && messageId ? JSON.stringify([sessionId, messageId]) : /* @__PURE__ */ Symbol();
  const previous = records.get(key);
  if (!previous || usage.inputTokens + usage.outputTokens > previous.inputTokens + previous.outputTokens) {
    records.set(key, usage);
  }
}
function readDatabase(filename, visit) {
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
  const db = new DatabaseSync(filename, { readOnly: true, timeout: 1500 });
  try {
    db.exec("PRAGMA trusted_schema = OFF");
    visit(db);
  } finally {
    db.close();
  }
}
var OPENCODE_SQL_FIELDS = `
  id AS messageId, session_id AS sessionId,
  json_extract(data, '$.tokens.input') AS input,
  json_extract(data, '$.tokens.output') AS output,
  json_extract(data, '$.tokens.cache.read') AS cacheRead,
  json_extract(data, '$.tokens.cache.write') AS cacheWrite,
  json_extract(data, '$.tokens.reasoning') AS reasoning`;
function readOpenCodeDatabase(filename, records) {
  readDatabase(filename, (db) => {
    const present = db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'
      AND name IN ('message', 'session_message')`).all();
    if (!present.length) throw new Error("Unknown OpenCode schema");
    const queries = {
      message: `SELECT ${OPENCODE_SQL_FIELDS},
        json_extract(data, '$.time.created') AS timestamp,
        COALESCE(json_extract(data, '$.modelID'), json_extract(data, '$.model.modelID')) AS model
        FROM message WHERE json_extract(data, '$.role') = 'assistant'`,
      session_message: `SELECT ${OPENCODE_SQL_FIELDS},
        COALESCE(json_extract(data, '$.time.created'), time_created) AS timestamp,
        COALESCE(json_extract(data, '$.model.id'), json_extract(data, '$.modelID')) AS model
        FROM session_message WHERE type = 'assistant'`
    };
    for (const { name } of present) {
      for (const row of db.prepare(queries[name]).iterate()) {
        storeRecord(records, row.sessionId, row.messageId, event(row));
      }
    }
  });
}
function readOpenCodeJson(filename, sessionId, records) {
  const row = JSON.parse(readFileSync2(filename, "utf8"));
  if (row?.role !== "assistant") return;
  const tokens = row.tokens;
  storeRecord(records, row.sessionID || sessionId, row.id || path2.basename(filename, ".json"), event({
    model: row.modelID || row.model?.modelID || row.model?.id,
    timestamp: row.time?.created,
    input: tokens?.input,
    output: tokens?.output,
    cacheRead: tokens?.cache?.read,
    cacheWrite: tokens?.cache?.write,
    reasoning: tokens?.reasoning
  }));
}
function readOpenCode(home, env, platform2, progress) {
  const roots = dataRoots(home, env).map((root) => path2.join(root, "opencode"));
  if (platform2 === "win32") {
    roots.push(path2.join(env.LOCALAPPDATA?.trim() || path2.join(home, "AppData", "Local"), "opencode"));
  }
  const records = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  for (const candidate of roots) {
    const root = existingPath(candidate, true);
    if (!root || visited.has(root)) continue;
    visited.add(root);
    const dbFile = existingPath(path2.join(root, "opencode.db"), false);
    if (dbFile && !visited.has(dbFile)) {
      visited.add(dbFile);
      progress.files++;
      readOpenCodeDatabase(dbFile, records);
    }
    const storage = existingPath(path2.join(root, "storage"), true);
    const legacy = storage && existingPath(path2.join(storage, "message"), true);
    if (!legacy || visited.has(legacy)) continue;
    visited.add(legacy);
    for (const directory of directories(legacy)) {
      const sessionId = path2.basename(directory);
      if (!sessionId.startsWith("ses_")) continue;
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (!entry.name.endsWith(".json") || !(entry.isFile() || entry.isSymbolicLink())) continue;
        const filename = path2.join(directory, entry.name);
        const real = existingPath(filename, false);
        if (!real || visited.has(real)) continue;
        visited.add(real);
        progress.files++;
        readOpenCodeJson(filename, sessionId, records);
      }
    }
  }
  return records.values();
}
function readDevin(home, env, platform2, progress) {
  const roots = platform2 === "win32" ? [path2.join(env.APPDATA?.trim() || path2.join(home, "AppData", "Roaming"), "Devin")] : dataRoots(home, env).map((root) => path2.join(root, "devin"));
  const records = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  for (const root of roots) {
    const store = existingPath(root, true);
    const cli = store && existingPath(path2.join(store, "cli"), true);
    const filename = cli && existingPath(path2.join(cli, "sessions.db"), false);
    if (!filename || visited.has(filename)) continue;
    visited.add(filename);
    progress.files++;
    readDatabase(filename, (db) => {
      const sessionColumns = db.prepare("PRAGMA table_info(sessions)").all().map(({ name }) => name);
      const sessionModel = sessionColumns.includes("id") && sessionColumns.includes("model");
      const query = `SELECT m.session_id AS sessionId,
        json_extract(chat_message, '$.message_id') AS messageId,
        json_extract(chat_message, '$.metadata.created_at') AS timestamp,
        m.created_at AS fallbackTimestamp,
        json_extract(chat_message, '$.metadata.generation_model') AS model,
        json_extract(chat_message, '$.metadata.metrics.input_tokens') AS input,
        json_extract(chat_message, '$.metadata.metrics.output_tokens') AS output,
        json_extract(chat_message, '$.metadata.metrics.cache_read_tokens') AS cacheRead,
        json_extract(chat_message, '$.metadata.metrics.cache_creation_tokens') AS cacheWrite
        ${sessionModel ? ", s.model AS fallbackModel" : ""}
        FROM message_nodes m ${sessionModel ? "LEFT JOIN sessions s ON s.id = m.session_id" : ""}
        WHERE json_extract(chat_message, '$.role') = 'assistant'`;
      for (const row of db.prepare(query).iterate()) {
        storeRecord(records, row.sessionId, row.messageId, event({
          ...row,
          model: row.model || row.fallbackModel,
          timestamp: isoTime(row.timestamp) || row.fallbackTimestamp
        }));
      }
    });
  }
  return records.values();
}
function* zstdFrames(bytes) {
  let offset = 0;
  while (offset + 4 <= bytes.length) {
    const start = offset;
    const magic = bytes.readUInt32LE(offset);
    offset += 4;
    if (magic >>> 4 === 25481893) {
      if (offset + 4 > bytes.length) return;
      offset += 4 + bytes.readUInt32LE(offset);
      continue;
    }
    if (magic !== 4247762216) throw new Error("Invalid DSH archive frame");
    if (offset >= bytes.length) return;
    const descriptor = bytes[offset++];
    const singleSegment = (descriptor & 32) !== 0;
    const contentSizeFlag = descriptor >>> 6;
    const contentSizeBytes = contentSizeFlag === 0 ? Number(singleSegment) : 1 << contentSizeFlag;
    offset += Number(!singleSegment) + [0, 1, 2, 4][descriptor & 3] + contentSizeBytes;
    let finalBlock = false;
    while (!finalBlock) {
      if (offset + 3 > bytes.length) return;
      const header = bytes.readUIntLE(offset, 3);
      const type = header >>> 1 & 3;
      if (type === 3) throw new Error("Invalid DSH archive block");
      offset += 3 + (type === 1 ? 1 : header >>> 3);
      finalBlock = (header & 1) !== 0;
    }
    if (descriptor & 4) offset += 4;
    if (offset > bytes.length) return;
    yield bytes.subarray(start, offset);
  }
}
function* sessionChunks(filename, compressed) {
  if (statSync(filename).size > DSH_MAX_FILE_BYTES) throw new Error("DSH log exceeds size limit");
  const bytes = readFileSync2(filename);
  if (bytes.length > DSH_MAX_FILE_BYTES) throw new Error("DSH log exceeds size limit");
  if (!compressed) {
    yield bytes;
    return;
  }
  let decoded = 0;
  for (const frame of zstdFrames(bytes)) {
    const chunk = zlib2.zstdDecompressSync(frame, { maxOutputLength: Math.max(1, DSH_MAX_OUTPUT_BYTES - decoded) });
    decoded += chunk.length;
    if (decoded > DSH_MAX_OUTPUT_BYTES) throw new Error("DSH archive exceeds size limit");
    yield chunk;
  }
}
function* sessionRecords(chunks) {
  const decoder = new StringDecoder("utf8");
  let tail = "";
  for (const chunk of chunks) {
    const text = tail + decoder.write(chunk);
    let start = 0;
    for (let end = text.indexOf("\n"); end >= 0; end = text.indexOf("\n", start)) {
      const line = text.slice(start, end).trim();
      if (line) yield JSON.parse(line);
      start = end + 1;
    }
    tail = text.slice(start);
  }
  const last = (tail + decoder.end()).trim();
  if (!last) return;
  let row;
  try {
    row = JSON.parse(last);
  } catch {
    return;
  }
  yield row;
}
function dshSessionFile(directory) {
  const choices = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    const match = DSH_FILENAME.exec(entry.name);
    if (!match) continue;
    choices.push({
      filename: path2.join(directory, entry.name),
      version: Number(match[1] || 0),
      compressed: Boolean(match[2])
    });
  }
  choices.sort((a, b) => b.version - a.version || Number(b.compressed) - Number(a.compressed));
  return choices[0];
}
function readDshSession(file) {
  if (file.version > DSH_MAX_VERSION) throw new Error("Unsupported DSH session version");
  let header;
  let inheritedCut = null;
  let size = 0;
  const messages = [];
  for (const row of sessionRecords(sessionChunks(file.filename, file.compressed))) {
    size++;
    if (!header) {
      if (row?.type !== "session" || typeof row.id !== "string" || !row.id || row.version !== file.version) {
        throw new Error("Invalid DSH session header");
      }
      header = { id: row.id, parentId: row.parentSession, seedLength: row.seedLength, isSeeded: row.isSeeded };
      continue;
    }
    const seq = Number.isSafeInteger(row?.seq) && row.seq >= 0 ? row.seq : null;
    if (file.version >= 2 && row?.type === "session/end-seed" && row.data?.inherited === true) {
      if (seq === null) throw new Error("Invalid DSH seed boundary");
      inheritedCut = seq;
    }
    if (row?.type !== "assistant/message" || !row.data?.usage) continue;
    const usage = row.data.usage;
    const message = row.data.message;
    const normalized = event({
      model: message?.source?.model,
      timestamp: row.time,
      input: usage.inputTokens,
      output: usage.outputTokens,
      cacheRead: usage.cacheReadTokens,
      cacheWrite: usage.cacheWriteTokens,
      reasoning: usage.reasoningTokens,
      reasoningInOutput: true
    });
    if (normalized) messages.push({ id: message?.id, seq, event: normalized });
  }
  if (!header) throw new Error("Missing DSH session header");
  if (file.version >= 2 && header.isSeeded !== (inheritedCut !== null)) {
    throw new Error("Incomplete DSH seed metadata");
  }
  return {
    id: header.id,
    parentId: header.parentId,
    cut: file.version >= 2 ? inheritedCut : count(header.seedLength),
    version: file.version,
    size,
    messages
  };
}
function* dshUsage(sessions) {
  for (const session of sessions.values()) {
    const parent = session.cut > 0 ? sessions.get(session.parentId) : null;
    const mixedVersions = parent && parent.version !== session.version;
    const index = new Map(parent?.messages.map((message) => [mixedVersions ? message.id : message.seq, message.event]));
    const records = /* @__PURE__ */ new Map();
    for (const { seq, id, event: usage } of session.messages) {
      if (seq !== null && seq < session.cut) {
        const key = mixedVersions ? id : seq;
        const original = key != null ? index.get(key) : null;
        if (original && original.model === usage.model && BILLING_FIELDS.every((field) => original[field] === usage[field])) {
          continue;
        }
      }
      storeRecord(records, session.id, id, usage);
    }
    yield* records.values();
  }
}
function readDsh(home, env, _platform, progress) {
  const configured = env.DSH_HOME?.trim();
  let dshHome = configured || path2.join(home, ".dsh");
  if (dshHome === "~") dshHome = home;
  if (/^~[\\/]/.test(dshHome)) dshHome = path2.join(home, dshHome.slice(2));
  const dshRoot = existingPath(dshHome, true);
  const root = dshRoot && existingPath(path2.join(dshRoot, "sessions"), true);
  const sessions = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  if (!root) return sessions.values();
  for (const project of directories(root)) {
    for (const directory of directories(project)) {
      const file = dshSessionFile(directory);
      if (!file) continue;
      const real = existingPath(file.filename, false);
      if (!real || visited.has(real)) continue;
      visited.add(real);
      progress.files++;
      const session = readDshSession({ ...file, filename: real });
      const old = sessions.get(session.id);
      if (!old || session.version > old.version || session.version === old.version && session.size > old.size) {
        sessions.set(session.id, session);
      }
    }
  }
  return dshUsage(sessions);
}
async function readNativeSqlite({
  homeDir = homedir2(),
  now = Date.now(),
  emit,
  env = process.env,
  platform: platform2 = process.platform
}) {
  const progress = { files: 0, failedSources: [] };
  const sources = [["OpenCode", readOpenCode], ["DeepSeek Harness", readDsh], ["Devin", readDevin]];
  for (const [source, reader] of sources) {
    let records;
    try {
      records = reader(homeDir, env, platform2, progress);
    } catch {
      progress.failedSources.push(source);
      continue;
    }
    for (const record of records) {
      if (Date.parse(record.startedAt) <= now) emit({ source, ...record });
    }
  }
  return progress;
}

// src/auto-update.mjs
import { createHash as createHash2, createPublicKey, verify } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat as lstat3, mkdtemp, readFile as readFile2, rename, rm, writeFile } from "node:fs/promises";
import path3 from "node:path";
var FILE = "token-usage-collector.mjs";
var MANIFEST = "https://www.lexmet.com/collector/update.json";
var BUNDLE = "https://www.lexmet.com/collector/token-usage-collector.mjs";
var PUBLIC_KEY = createPublicKey({
  key: Buffer.from("MCowBQYDK2VwAyEAVEI8QbqJwqXX3R1TgcwfrXV/r7zqE47orYbHHjAekyo=", "base64"),
  format: "der",
  type: "spki"
});
var MAX_BYTES = 4 * 1024 * 1024;
var digest = (data) => createHash2("sha256").update(data).digest("hex");
var checksum = (bytes) => digest(bytes) + "  " + FILE + "\n";
function versionParts(version) {
  if (typeof version !== "string" || !/^(?:0|[1-9]\d{0,6})(?:\.(?:0|[1-9]\d{0,6})){2}$/.test(version)) {
    throw new Error("Invalid collector version");
  }
  return version.split(".").map(Number);
}
function newer(candidate, current) {
  const a = versionParts(candidate), b = versionParts(current);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
function releaseMessage({ version, size, sha256 }) {
  versionParts(version);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BYTES || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error("Invalid release metadata");
  return Buffer.from(["LexMet collector v1", FILE, version, size, sha256, ""].join("\n"));
}
function verifyRelease(manifest, bytes, key = PUBLIC_KEY) {
  if (!manifest || Object.keys(manifest).sort().join(",") !== "sha256,signature,size,version" || typeof manifest.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(manifest.signature) || !verify(null, releaseMessage(manifest), key, Buffer.from(manifest.signature, "base64"))) {
    throw new Error("Invalid collector release signature");
  }
  if (bytes !== void 0 && (bytes.length !== manifest.size || digest(bytes) !== manifest.sha256)) {
    throw new Error("Signed release does not match collector");
  }
}
async function download(url, limit, request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12e3);
  try {
    const response = await request(url, {
      signal: controller.signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store"
    });
    if (response.status !== 200 || response.url !== url || response.redirected || !response.body || Number(response.headers.get("content-length")) > limit) throw new Error("Unexpected release response");
    const parts = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > limit) throw new Error("Oversized release");
      parts.push(chunk);
    }
    return Buffer.concat(parts, length);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
async function updateEnabled(dataDir) {
  try {
    await lstat3(path3.join(dataDir, "auto-update.disabled"));
    return false;
  } catch (error) {
    if (error.code === "ENOENT") return true;
    throw error;
  }
}
async function setUpdateEnabled(dataDir, enabled) {
  const marker = path3.join(dataDir, "auto-update.disabled");
  if (enabled) return rm(marker, { force: true });
  if (await updateEnabled(dataDir)) await writeFile(marker, "", { mode: 384, flag: "wx" });
}
async function checkForUpdate(dataDir, entry, current, { request = fetch, key = PUBLIC_KEY } = {}) {
  const dir = path3.join(dataDir, "app");
  const target = path3.join(dir, FILE);
  if (path3.resolve(entry) !== target || !await updateEnabled(dataDir)) return "disabled";
  if (!(await lstat3(dir)).isDirectory() || !(await lstat3(target)).isFile()) return "skipped";
  const original = await readFile2(target);
  const manifest = JSON.parse((await download(MANIFEST, 4096, request)).toString("utf8"));
  verifyRelease(manifest, void 0, key);
  if (!newer(manifest.version, current)) return "current";
  const next = await download(BUNDLE, manifest.size, request);
  verifyRelease(manifest, next, key);
  const stage = await mkdtemp(path3.join(dir, ".update-"));
  const file = path3.join(stage, FILE);
  const sum = target + ".sha256";
  try {
    await writeFile(file, next, { mode: 448, flag: "wx" });
    const options = { windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 8e3, maxBuffer: 4096 };
    execFileSync(process.execPath, ["--check", file], options);
    const reported = execFileSync(process.execPath, [file, "--version"], options).toString().trim();
    if (reported !== manifest.version) throw new Error("Incompatible collector");
    verifyRelease(manifest, await readFile2(file), key);
    if (!await updateEnabled(dataDir) || !(await readFile2(target)).equals(original)) return "skipped";
    await writeFile(file + ".previous", original, { mode: 448, flag: "wx" });
    await writeFile(file + ".oldsum", checksum(original), { mode: 384, flag: "wx" });
    await writeFile(file + ".sha256", checksum(next), { mode: 384, flag: "wx" });
    await rename(file + ".previous", target + ".previous");
    await rename(file + ".sha256", sum);
    try {
      await rename(file, target);
    } catch (error) {
      await rename(file + ".oldsum", sum);
      throw error;
    }
    return "installed";
  } finally {
    await rm(stage, { recursive: true, force: true }).catch(() => {
    });
  }
}

// src/generated-pricing-catalog.mjs
var generated_pricing_catalog_default = {
  "schemaVersion": 1,
  "catalogVersion": "sub2-47f8e64774c815684646",
  "generatedAt": "2026-07-28T23:36:53.000Z",
  "upstream": {
    "repository": "https://github.com/Wei-Shaw/model-price-repo",
    "commit": "0ea166816ee6f2f6bc0c719c71b9e3699e565281",
    "sha256": "ef94297cac6b4f396e830305a4d69b63bd12a7655324ced53703e3ad1d114261"
  },
  "aliases": {
    "gpt-5.6": "gpt-5.6-sol",
    "gpt-5-6": "gpt-5.6-sol",
    "claude-sonnet-4": "claude-sonnet-4-20250514",
    "claude-opus-4": "claude-opus-4-20250514"
  },
  "models": {
    "claude-3-7-sonnet-20250219": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-3-haiku-20240307": {
      "provider": "Anthropic",
      "rates": {
        "input": 25e4,
        "output": 125e4,
        "cacheRead": 3e4,
        "cacheWrite5m": 3e5,
        "cacheWrite1h": 6e6
      }
    },
    "claude-3-opus-20240229": {
      "provider": "Anthropic",
      "rates": {
        "input": 15e6,
        "output": 75e6,
        "cacheRead": 15e5,
        "cacheWrite5m": 1875e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-4-opus-20250514": {
      "provider": "Anthropic",
      "rates": {
        "input": 15e6,
        "output": 75e6,
        "cacheRead": 15e5,
        "cacheWrite5m": 1875e4,
        "cacheWrite1h": 3e7
      }
    },
    "claude-4-sonnet-20250514": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-fable-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 1e7,
        "output": 5e7,
        "cacheRead": 1e6,
        "cacheWrite5m": 125e5,
        "cacheWrite1h": 2e7
      }
    },
    "claude-haiku-4-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 1e6,
        "output": 5e6,
        "cacheRead": 1e5,
        "cacheWrite5m": 125e4,
        "cacheWrite1h": 2e6
      }
    },
    "claude-haiku-4-5-20251001": {
      "provider": "Anthropic",
      "rates": {
        "input": 1e6,
        "output": 5e6,
        "cacheRead": 1e5,
        "cacheWrite5m": 125e4,
        "cacheWrite1h": 2e6
      }
    },
    "claude-mythos-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 1e7,
        "output": 5e7,
        "cacheRead": 1e6,
        "cacheWrite5m": 125e5,
        "cacheWrite1h": 2e7
      }
    },
    "claude-opus-4-1": {
      "provider": "Anthropic",
      "rates": {
        "input": 15e6,
        "output": 75e6,
        "cacheRead": 15e5,
        "cacheWrite5m": 1875e4,
        "cacheWrite1h": 3e7
      }
    },
    "claude-opus-4-1-20250805": {
      "provider": "Anthropic",
      "rates": {
        "input": 15e6,
        "output": 75e6,
        "cacheRead": 15e5,
        "cacheWrite5m": 1875e4,
        "cacheWrite1h": 3e7
      }
    },
    "claude-opus-4-20250514": {
      "provider": "Anthropic",
      "rates": {
        "input": 15e6,
        "output": 75e6,
        "cacheRead": 15e5,
        "cacheWrite5m": 1875e4,
        "cacheWrite1h": 3e7
      }
    },
    "claude-opus-4-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-5-20251101": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-6": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-6-20260205": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-6-thinking": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-7": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-7-20260416": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-4-8": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-opus-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 5e6,
        "output": 25e6,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "cacheWrite1h": 1e7
      }
    },
    "claude-sonnet-4-20250514": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-sonnet-4-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-sonnet-4-5-20250929": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-sonnet-4-5-20250929-v1:0": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-sonnet-4-6": {
      "provider": "Anthropic",
      "rates": {
        "input": 3e6,
        "output": 15e6,
        "cacheRead": 3e5,
        "cacheWrite5m": 375e4,
        "cacheWrite1h": 6e6
      }
    },
    "claude-sonnet-5": {
      "provider": "Anthropic",
      "rates": {
        "input": 2e6,
        "output": 1e7,
        "cacheRead": 2e5,
        "cacheWrite5m": 25e5,
        "cacheWrite1h": 4e6
      }
    },
    "codex-auto-review": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 3e7,
        "cacheRead": 5e5,
        "longInput": 1e7,
        "longOutput": 45e6,
        "longCacheRead": 1e6
      },
      "longContextThresholdTokens": 272e3
    },
    "deepseek-chat": {
      "provider": "DeepSeek",
      "rates": {
        "input": 28e4,
        "output": 42e4,
        "cacheRead": 28e3
      }
    },
    "deepseek-reasoner": {
      "provider": "DeepSeek",
      "rates": {
        "input": 28e4,
        "output": 42e4,
        "cacheRead": 28e3
      }
    },
    "deepseek-v3-2-251201": {
      "provider": "DeepSeek",
      "rates": {
        "input": 0,
        "output": 0
      }
    },
    "deepseek-v4-flash": {
      "provider": "DeepSeek",
      "rates": {
        "input": 14e4,
        "output": 28e4,
        "cacheRead": 2800,
        "cacheWrite5m": 0
      }
    },
    "deepseek-v4-pro": {
      "provider": "DeepSeek",
      "rates": {
        "input": 435e3,
        "output": 87e4,
        "cacheRead": 3625,
        "cacheWrite5m": 0
      }
    },
    "gemini-2.0-flash": {
      "provider": "Google",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 25e3
      }
    },
    "gemini-2.0-flash-001": {
      "provider": "Google",
      "rates": {
        "input": 15e4,
        "output": 6e5,
        "cacheRead": 37500
      }
    },
    "gemini-2.0-flash-exp-image-generation": {
      "provider": "Google",
      "rates": {
        "input": 0,
        "output": 0
      }
    },
    "gemini-2.0-flash-lite": {
      "provider": "Google",
      "rates": {
        "input": 75e3,
        "output": 3e5,
        "cacheRead": 18750
      }
    },
    "gemini-2.0-flash-lite-001": {
      "provider": "Google",
      "rates": {
        "input": 75e3,
        "output": 3e5,
        "cacheRead": 18750
      }
    },
    "gemini-2.5-computer-use-preview-10-2025": {
      "provider": "Google",
      "rates": {
        "input": 125e4,
        "output": 1e7
      }
    },
    "gemini-2.5-flash": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 3e4
      }
    },
    "gemini-2.5-flash-image": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 3e4
      }
    },
    "gemini-2.5-flash-lite": {
      "provider": "Google",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 1e4
      }
    },
    "gemini-2.5-flash-lite-preview-06-17": {
      "provider": "Google",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 25e3
      }
    },
    "gemini-2.5-flash-lite-preview-09-2025": {
      "provider": "Google",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 1e4
      }
    },
    "gemini-2.5-flash-native-audio-latest": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5
      }
    },
    "gemini-2.5-flash-native-audio-preview-09-2025": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5
      }
    },
    "gemini-2.5-flash-native-audio-preview-12-2025": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5
      }
    },
    "gemini-2.5-flash-preview-09-2025": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 75e3
      }
    },
    "gemini-2.5-flash-preview-tts": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5
      }
    },
    "gemini-2.5-pro": {
      "provider": "Google",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gemini-2.5-pro-preview-tts": {
      "provider": "Google",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gemini-3-flash": {
      "provider": "Google",
      "rates": {
        "input": 5e5,
        "output": 3e6,
        "cacheRead": 5e4
      }
    },
    "gemini-3-flash-preview": {
      "provider": "Google",
      "rates": {
        "input": 5e5,
        "output": 3e6,
        "cacheRead": 5e4
      }
    },
    "gemini-3-pro-image": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6
      }
    },
    "gemini-3-pro-image-preview": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6
      }
    },
    "gemini-3-pro-preview": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6,
        "cacheRead": 2e5
      }
    },
    "gemini-3.1-flash-image": {
      "provider": "Google",
      "rates": {
        "input": 5e5,
        "output": 3e6
      }
    },
    "gemini-3.1-flash-image-preview": {
      "provider": "Google",
      "rates": {
        "input": 5e5,
        "output": 3e6
      }
    },
    "gemini-3.1-flash-lite": {
      "provider": "Google",
      "rates": {
        "input": 25e4,
        "output": 15e5,
        "cacheRead": 25e3
      }
    },
    "gemini-3.1-flash-lite-preview": {
      "provider": "Google",
      "rates": {
        "input": 25e4,
        "output": 15e5,
        "cacheRead": 25e3
      }
    },
    "gemini-3.1-flash-live-preview": {
      "provider": "Google",
      "rates": {
        "input": 75e4,
        "output": 45e5
      }
    },
    "gemini-3.1-pro-high": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6,
        "cacheRead": 2e5
      }
    },
    "gemini-3.1-pro-low": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6,
        "cacheRead": 2e5
      }
    },
    "gemini-3.1-pro-preview": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6,
        "cacheRead": 2e5
      }
    },
    "gemini-3.1-pro-preview-customtools": {
      "provider": "Google",
      "rates": {
        "input": 2e6,
        "output": 12e6,
        "cacheRead": 2e5
      }
    },
    "gemini-3.5-flash": {
      "provider": "Google",
      "rates": {
        "input": 15e5,
        "output": 9e6,
        "cacheRead": 15e4
      }
    },
    "gemini-3.5-flash-lite": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 3e4
      }
    },
    "gemini-3.6-flash": {
      "provider": "Google",
      "rates": {
        "input": 15e5,
        "output": 75e5,
        "cacheRead": 15e4
      }
    },
    "gemini-embedding-001": {
      "provider": "Google",
      "rates": {
        "input": 15e4,
        "output": 0
      }
    },
    "gemini-embedding-2": {
      "provider": "Google",
      "rates": {
        "input": 2e5,
        "output": 0
      }
    },
    "gemini-embedding-2-preview": {
      "provider": "Google",
      "rates": {
        "input": 2e5,
        "output": 0
      }
    },
    "gemini-exp-1206": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 3e4
      }
    },
    "gemini-flash-experimental": {
      "provider": "Google",
      "rates": {
        "input": 0,
        "output": 0
      }
    },
    "gemini-flash-latest": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 3e4
      }
    },
    "gemini-flash-lite-latest": {
      "provider": "Google",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 1e4
      }
    },
    "gemini-live-2.5-flash-preview-native-audio-09-2025": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 2e6,
        "cacheRead": 75e3
      }
    },
    "gemini-omni-flash-preview": {
      "provider": "Google",
      "rates": {
        "input": 15e5,
        "output": 9e6
      }
    },
    "gemini-pro-latest": {
      "provider": "Google",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gemini-robotics-er-1.5-preview": {
      "provider": "Google",
      "rates": {
        "input": 3e5,
        "output": 25e5,
        "cacheRead": 0
      }
    },
    "glm-5.1": {
      "provider": "zhipu",
      "rates": {
        "input": 14e5,
        "output": 44e5,
        "cacheRead": 28e4,
        "cacheWrite5m": 1e6
      }
    },
    "gpt-3.5-turbo": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e5,
        "output": 15e5
      }
    },
    "gpt-3.5-turbo-0125": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e5,
        "output": 15e5
      }
    },
    "gpt-3.5-turbo-1106": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e6,
        "output": 2e6
      }
    },
    "gpt-3.5-turbo-16k": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e6,
        "output": 4e6
      }
    },
    "gpt-3.5-turbo-instruct": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e5,
        "output": 2e6
      }
    },
    "gpt-3.5-turbo-instruct-0914": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e5,
        "output": 2e6
      }
    },
    "gpt-4": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 6e7
      }
    },
    "gpt-4-0125-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 3e7
      }
    },
    "gpt-4-0314": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 6e7
      }
    },
    "gpt-4-0613": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 6e7
      }
    },
    "gpt-4-1106-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 3e7
      }
    },
    "gpt-4-turbo": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 3e7
      }
    },
    "gpt-4-turbo-2024-04-09": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 3e7
      }
    },
    "gpt-4-turbo-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 3e7
      }
    },
    "gpt-4.1": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    },
    "gpt-4.1-2025-04-14": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    },
    "gpt-4.1-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e5,
        "output": 16e5,
        "cacheRead": 1e5
      }
    },
    "gpt-4.1-mini-2025-04-14": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e5,
        "output": 16e5,
        "cacheRead": 1e5
      }
    },
    "gpt-4.1-nano": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 25e3
      }
    },
    "gpt-4.1-nano-2025-04-14": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e5,
        "output": 4e5,
        "cacheRead": 25e3
      }
    },
    "gpt-4o": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-4o-2024-05-13": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 15e6
      }
    },
    "gpt-4o-2024-08-06": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-4o-2024-11-20": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-4o-audio-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-audio-preview-2024-12-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-audio-preview-2025-06-03": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5,
        "cacheRead": 75e3
      }
    },
    "gpt-4o-mini-2024-07-18": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5,
        "cacheRead": 75e3
      }
    },
    "gpt-4o-mini-audio-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5
      }
    },
    "gpt-4o-mini-audio-preview-2024-12-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5
      }
    },
    "gpt-4o-mini-realtime-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5,
        "cacheRead": 3e5
      }
    },
    "gpt-4o-mini-realtime-preview-2024-12-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5,
        "cacheRead": 3e5
      }
    },
    "gpt-4o-mini-search-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5,
        "cacheRead": 75e3
      }
    },
    "gpt-4o-mini-search-preview-2025-03-11": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e4,
        "output": 6e5,
        "cacheRead": 75e3
      }
    },
    "gpt-4o-mini-transcribe": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 5e6
      }
    },
    "gpt-4o-mini-transcribe-2025-03-20": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 5e6
      }
    },
    "gpt-4o-mini-transcribe-2025-12-15": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 5e6
      }
    },
    "gpt-4o-mini-tts": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-mini-tts-2025-03-20": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-mini-tts-2025-12-15": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-realtime-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 2e7,
        "cacheRead": 25e5
      }
    },
    "gpt-4o-realtime-preview-2024-12-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 2e7,
        "cacheRead": 25e5
      }
    },
    "gpt-4o-realtime-preview-2025-06-03": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 2e7,
        "cacheRead": 25e5
      }
    },
    "gpt-4o-search-preview": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-4o-search-preview-2025-03-11": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-4o-transcribe": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-4o-transcribe-diarize": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-5": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-2025-08-07": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-chat": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-chat-latest": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-codex": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e4,
        "output": 2e6,
        "cacheRead": 25e3
      }
    },
    "gpt-5-mini-2025-08-07": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e4,
        "output": 2e6,
        "cacheRead": 25e3
      }
    },
    "gpt-5-nano": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e4,
        "output": 4e5,
        "cacheRead": 5e3
      }
    },
    "gpt-5-nano-2025-08-07": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e4,
        "output": 4e5,
        "cacheRead": 5e3
      }
    },
    "gpt-5-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e6,
        "output": 12e7
      }
    },
    "gpt-5-pro-2025-10-06": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e6,
        "output": 12e7
      }
    },
    "gpt-5-search-api": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5-search-api-2025-10-14": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1-2025-11-13": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1-chat-latest": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1-codex": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1-codex-max": {
      "provider": "OpenAI",
      "rates": {
        "input": 125e4,
        "output": 1e7,
        "cacheRead": 125e3
      }
    },
    "gpt-5.1-codex-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e4,
        "output": 2e6,
        "cacheRead": 25e3
      }
    },
    "gpt-5.2": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.2-2025-12-11": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.2-chat-latest": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.2-codex": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.2-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 21e6,
        "output": 168e6
      }
    },
    "gpt-5.2-pro-2025-12-11": {
      "provider": "OpenAI",
      "rates": {
        "input": 21e6,
        "output": 168e6
      }
    },
    "gpt-5.3-chat-latest": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.3-codex": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.3-codex-spark": {
      "provider": "OpenAI",
      "rates": {
        "input": 175e4,
        "output": 14e6,
        "cacheRead": 175e3
      }
    },
    "gpt-5.4": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 15e6,
        "cacheRead": 25e4,
        "longInput": 5e6,
        "longOutput": 225e5,
        "longCacheRead": 5e5
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.4-2026-03-05": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 15e6,
        "cacheRead": 25e4,
        "longInput": 5e6,
        "longOutput": 225e5,
        "longCacheRead": 5e5
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.4-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 75e4,
        "output": 45e5,
        "cacheRead": 75e3
      }
    },
    "gpt-5.4-mini-2026-03-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 75e4,
        "output": 45e5,
        "cacheRead": 75e3
      }
    },
    "gpt-5.4-nano": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e5,
        "output": 125e4,
        "cacheRead": 2e4
      }
    },
    "gpt-5.4-nano-2026-03-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e5,
        "output": 125e4,
        "cacheRead": 2e4
      }
    },
    "gpt-5.4-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 18e7,
        "cacheRead": 3e6,
        "longInput": 6e7,
        "longOutput": 27e7,
        "longCacheRead": 6e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.4-pro-2026-03-05": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 18e7,
        "cacheRead": 3e6,
        "longInput": 6e7,
        "longOutput": 27e7,
        "longCacheRead": 6e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.5": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 3e7,
        "cacheRead": 5e5,
        "longInput": 1e7,
        "longOutput": 45e6,
        "longCacheRead": 1e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.5-2026-04-23": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 3e7,
        "cacheRead": 5e5,
        "longInput": 1e7,
        "longOutput": 45e6,
        "longCacheRead": 1e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.5-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 18e7,
        "cacheRead": 3e6,
        "longInput": 6e7,
        "longOutput": 27e7,
        "longCacheRead": 6e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.5-pro-2026-04-23": {
      "provider": "OpenAI",
      "rates": {
        "input": 3e7,
        "output": 18e7,
        "cacheRead": 3e6,
        "longInput": 6e7,
        "longOutput": 27e7,
        "longCacheRead": 6e6
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.6": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 3e7,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "longInput": 1e7,
        "longOutput": 45e6,
        "longCacheRead": 1e6,
        "longCacheWrite5m": 125e5
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.6-luna": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e6,
        "output": 6e6,
        "cacheRead": 1e5,
        "cacheWrite5m": 125e4,
        "longInput": 2e6,
        "longOutput": 9e6,
        "longCacheRead": 2e5,
        "longCacheWrite5m": 25e5
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.6-sol": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 3e7,
        "cacheRead": 5e5,
        "cacheWrite5m": 625e4,
        "longInput": 1e7,
        "longOutput": 45e6,
        "longCacheRead": 1e6,
        "longCacheWrite5m": 125e5
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-5.6-terra": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 15e6,
        "cacheRead": 25e4,
        "cacheWrite5m": 3125e3,
        "longInput": 5e6,
        "longOutput": 225e5,
        "longCacheRead": 5e5,
        "longCacheWrite5m": 625e4
      },
      "longContextThresholdTokens": 272e3
    },
    "gpt-audio": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-audio-1.5": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-audio-2025-08-28": {
      "provider": "OpenAI",
      "rates": {
        "input": 25e5,
        "output": 1e7
      }
    },
    "gpt-audio-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5
      }
    },
    "gpt-audio-mini-2025-10-06": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5
      }
    },
    "gpt-audio-mini-2025-12-15": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5
      }
    },
    "gpt-image-1.5": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-image-1.5-2025-12-16": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-image-2": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-image-2-2026-04-21": {
      "provider": "OpenAI",
      "rates": {
        "input": 5e6,
        "output": 1e7,
        "cacheRead": 125e4
      }
    },
    "gpt-realtime": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e6,
        "output": 16e6,
        "cacheRead": 4e5
      }
    },
    "gpt-realtime-1.5": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e6,
        "output": 16e6,
        "cacheRead": 4e5
      }
    },
    "gpt-realtime-2": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e6,
        "output": 16e6,
        "cacheRead": 4e5
      }
    },
    "gpt-realtime-2.1": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e6,
        "output": 24e6,
        "cacheRead": 4e5
      }
    },
    "gpt-realtime-2.1-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5,
        "cacheRead": 6e4
      }
    },
    "gpt-realtime-2025-08-28": {
      "provider": "OpenAI",
      "rates": {
        "input": 4e6,
        "output": 16e6,
        "cacheRead": 4e5
      }
    },
    "gpt-realtime-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5
      }
    },
    "gpt-realtime-mini-2025-10-06": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5,
        "cacheRead": 6e4
      }
    },
    "gpt-realtime-mini-2025-12-15": {
      "provider": "OpenAI",
      "rates": {
        "input": 6e5,
        "output": 24e5,
        "cacheRead": 6e4
      }
    },
    "grok-4.20-0309-non-reasoning": {
      "provider": "xai",
      "rates": {
        "input": 125e4,
        "output": 25e5,
        "cacheRead": 2e5
      }
    },
    "grok-4.20-0309-reasoning": {
      "provider": "xai",
      "rates": {
        "input": 125e4,
        "output": 25e5,
        "cacheRead": 2e5
      }
    },
    "grok-4.20-multi-agent-0309": {
      "provider": "xai",
      "rates": {
        "input": 125e4,
        "output": 25e5,
        "cacheRead": 2e5
      }
    },
    "grok-4.3": {
      "provider": "xai",
      "rates": {
        "input": 125e4,
        "output": 25e5,
        "cacheRead": 2e5
      }
    },
    "grok-4.5": {
      "provider": "xai",
      "rates": {
        "input": 2e6,
        "output": 6e6,
        "cacheRead": 5e5
      }
    },
    "grok-build-0.1": {
      "provider": "xai",
      "rates": {
        "input": 1e6,
        "output": 2e6,
        "cacheRead": 2e5
      }
    },
    "kimi-k2.5": {
      "provider": "moonshot",
      "rates": {
        "input": 6e5,
        "output": 225e4,
        "cacheRead": 1e5,
        "cacheWrite5m": 6e5
      }
    },
    "kimi-k2.6": {
      "provider": "moonshot",
      "rates": {
        "input": 954e3,
        "output": 3961e3,
        "cacheRead": 161e3,
        "cacheWrite5m": 954e3
      }
    },
    "minimax-m2.7": {
      "provider": "minimax",
      "rates": {
        "input": 3e5,
        "output": 12e5,
        "cacheRead": 6e4,
        "cacheWrite5m": 375e3
      }
    },
    "o1-2024-12-17": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e6,
        "output": 6e7,
        "cacheRead": 75e5
      }
    },
    "o1-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e7,
        "output": 6e8
      }
    },
    "o1-pro-2025-03-19": {
      "provider": "OpenAI",
      "rates": {
        "input": 15e7,
        "output": 6e8
      }
    },
    "o3": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    },
    "o3-2025-04-16": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    },
    "o3-deep-research": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 4e7,
        "cacheRead": 25e5
      }
    },
    "o3-deep-research-2025-06-26": {
      "provider": "OpenAI",
      "rates": {
        "input": 1e7,
        "output": 4e7,
        "cacheRead": 25e5
      }
    },
    "o3-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 11e5,
        "output": 44e5,
        "cacheRead": 55e4
      }
    },
    "o3-mini-2025-01-31": {
      "provider": "OpenAI",
      "rates": {
        "input": 11e5,
        "output": 44e5,
        "cacheRead": 55e4
      }
    },
    "o3-pro": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e7,
        "output": 8e7
      }
    },
    "o3-pro-2025-06-10": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e7,
        "output": 8e7
      }
    },
    "o4-mini": {
      "provider": "OpenAI",
      "rates": {
        "input": 11e5,
        "output": 44e5,
        "cacheRead": 275e3
      }
    },
    "o4-mini-2025-04-16": {
      "provider": "OpenAI",
      "rates": {
        "input": 11e5,
        "output": 44e5,
        "cacheRead": 275e3
      }
    },
    "o4-mini-deep-research": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    },
    "o4-mini-deep-research-2025-06-26": {
      "provider": "OpenAI",
      "rates": {
        "input": 2e6,
        "output": 8e6,
        "cacheRead": 5e5
      }
    }
  }
};

// src/token-usage-collector.mjs
import { gzipSync } from "node:zlib";
var VERSION = "0.5.2";
var PRICING_VERSION = generated_pricing_catalog_default.catalogVersion;
var STATE_VERSION = 7;
var PAIR_URL = "https://api.lexmet.com/api/token/v1/devices/pair";
var HEARTBEAT_URL = "https://api.lexmet.com/api/token/v1/devices/heartbeat";
var UPLOAD_URL = "https://api.lexmet.com/api/token/v1/usage-events/batch";
var RECONCILE_URL = "https://api.lexmet.com/api/token/v1/usage-events/reconcile";
var ANTIGRAVITY_UPLOAD_URL = "https://api.lexmet.com/api/token/v1/antigravity/events";
var ALLOWED_NETWORK_URLS = /* @__PURE__ */ new Set([
  PAIR_URL,
  HEARTBEAT_URL,
  UPLOAD_URL,
  RECONCILE_URL,
  ANTIGRAVITY_UPLOAD_URL
]);
var DEFAULT_REQUEST_TIMEOUT_MS = 2e4;
var UPLOAD_REQUEST_TIMEOUT_MS = 12e4;
var ANTIGRAVITY_UPLOAD_BATCH_SIZE = 100;
var ANTIGRAVITY_STATUS_COUNTS = [
  "files",
  "supportedFiles",
  "failedFiles",
  "unsupportedFiles",
  "unsupportedSessions",
  "invalidRows",
  "unattributedCalls",
  "excludedCalls",
  "t3Candidates"
];
var ANTIGRAVITY_INCOMPLETE_MESSAGES = {
  sqlite_unavailable: "SQLite unavailable. Use a Node.js version with node:sqlite or install a compatible sqlite3 and rerun repair.",
  no_source: "No readable Antigravity usage source found. Run token-usage doctor and check where this account stores conversations.",
  unsupported: "Existing Antigravity data uses a storage format this collector cannot read.",
  partial: "Some Antigravity records could not be read. The next scheduled run will retry.",
  profile_required: "Choose a T3 ID from token-usage antigravity-profiles or use default for desktop/CLI, then rerun repair with --antigravity-t3-profile (Windows: -AntigravityT3Profile).",
  upload_failed: "Antigravity upload was not fully acknowledged. The next scheduled run will retry."
};
var SHANGHAI_DATE_FORMAT = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
var MAX_JSONL_RECORD_BYTES = 8 * 1024 * 1024;
var MAX_JSON_DEPTH = 64;
var MAX_JSON_STRING_LENGTH = 1024 * 1024;
var MAX_PROJECTED_STRING_LENGTH = 512;
var CODEX_LOG_SUFFIX = /\.jsonl(?:\.zst)?$/;
var CODEX_COMPRESSED_SUFFIX = ".jsonl.zst";
var CODEX_PROJECTION_PATHS = [
  "$.timestamp",
  "$.type",
  "$.payload.id",
  "$.payload.timestamp",
  "$.payload.model_provider",
  "$.payload.model",
  "$.payload.forked_from_id",
  "$.payload.parent_thread_id",
  "$.payload.thread_source",
  "$.payload.source",
  "$.payload.source.subagent.parent_thread_id",
  "$.payload.source.subagent.thread_spawn.parent_thread_id",
  "$.payload.type",
  "$.payload.started_at",
  "$.payload.info.model",
  "$.payload.info.total_token_usage.*",
  "$.payload.info.last_token_usage.*"
];
var CLAUDE_PROJECTION_PATHS = [
  "$.timestamp",
  "$.type",
  "$.sessionId",
  "$.uuid",
  "$.message.id",
  "$.message.model",
  "$.message.usage.*",
  "$.message.usage.cache_creation.ephemeral_5m_input_tokens",
  "$.message.usage.cache_creation.ephemeral_1h_input_tokens"
];
var HERMES_API_CALL_PATTERN = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d{3}) INFO \[([^\]]+)\] agent\.conversation_loop: API call #[^:]+: model=(\S+) provider=(\S+) in=(\d+) out=(\d+) total=(\d+)(?: latency=\S+s)?(?: cache=(\d+)\/\d+ \([^)]*\))?/;
var HOME_DIR = path4.resolve(process.env.TOKEN_USAGE_HOME || homedir3());
var DATA_DIR = process.env.TOKEN_USAGE_DATA_DIR ? path4.resolve(process.env.TOKEN_USAGE_DATA_DIR) : process.platform === "win32" ? path4.join(
  process.env.LOCALAPPDATA || path4.join(HOME_DIR, "AppData", "Local"),
  "TokenUsage"
) : path4.join(HOME_DIR, ".token-usage");
var CONFIG_PATH = path4.join(DATA_DIR, "config.json");
var STATE_PATH = path4.join(DATA_DIR, "state.json");
var ANTIGRAVITY_STATE_PATH = path4.join(DATA_DIR, "antigravity-state.json");
var STATUS_PATH = path4.join(DATA_DIR, "status.json");
var LOG_PATH = path4.join(DATA_DIR, "collector.log");
var RUN_LOCK_DIR = path4.join(DATA_DIR, ".sync-lock");
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function numberValue(value) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0;
}
function normalizedModelName(value) {
  return String(value || "").trim().toLowerCase().replace(/[._\s]+/g, "-").replace(/-+/g, "-");
}
var catalogModelNames = /* @__PURE__ */ new Map();
for (const modelName3 of Object.keys(generated_pricing_catalog_default.models)) {
  catalogModelNames.set(modelName3.toLowerCase(), modelName3);
  catalogModelNames.set(normalizedModelName(modelName3), modelName3);
}
for (const [alias, target] of Object.entries(generated_pricing_catalog_default.aliases || {})) {
  catalogModelNames.set(alias.toLowerCase(), target);
  catalogModelNames.set(normalizedModelName(alias), target);
}
function catalogEntryForModel(model) {
  const value = String(model || "").trim();
  const canonical = catalogModelNames.get(value.toLowerCase()) || catalogModelNames.get(normalizedModelName(value));
  if (!canonical) return null;
  const entry = generated_pricing_catalog_default.models[canonical];
  return entry ? { canonical, ...entry } : null;
}
function componentCostMicros(tokens, rateMicrosPerMillion) {
  const count2 = BigInt(numberValue(tokens));
  const rate = BigInt(numberValue(rateMicrosPerMillion));
  return Number((count2 * rate + 500000n) / 1000000n);
}
function estimateApiCost({
  provider,
  model,
  inputTokens,
  outputTokens,
  cacheReadTokens,
  cacheWriteTokens,
  cacheWrite5mTokens,
  cacheWrite1hTokens
}) {
  const input = numberValue(inputTokens);
  const output = numberValue(outputTokens);
  const cacheRead = Math.min(input, numberValue(cacheReadTokens));
  const availableForWrite = Math.max(0, input - cacheRead);
  const splitProvided = cacheWrite5mTokens !== void 0 || cacheWrite1hTokens !== void 0;
  const requestedWrite5m = splitProvided ? numberValue(cacheWrite5mTokens) : numberValue(cacheWriteTokens);
  const cacheWrite5m = Math.min(availableForWrite, requestedWrite5m);
  const cacheWrite1h = Math.min(
    Math.max(0, availableForWrite - cacheWrite5m),
    splitProvided ? numberValue(cacheWrite1hTokens) : 0
  );
  const cacheWrite = cacheWrite5m + cacheWrite1h;
  const uncachedInput = Math.max(0, input - cacheRead - cacheWrite);
  const price = catalogEntryForModel(model);
  if (!price) return null;
  const longContext = Number.isSafeInteger(price.longContextThresholdTokens) && input > price.longContextThresholdTokens;
  const rates = price.rates || {};
  const inputRate = longContext && rates.longInput !== void 0 ? rates.longInput : rates.input;
  const outputRate = longContext && rates.longOutput !== void 0 ? rates.longOutput : rates.output;
  const cacheReadRate = longContext && rates.longCacheRead !== void 0 ? rates.longCacheRead : rates.cacheRead ?? rates.input;
  const cacheWrite5mRate = longContext && rates.longCacheWrite5m !== void 0 ? rates.longCacheWrite5m : rates.cacheWrite5m ?? rates.input;
  const cacheWrite1hRate = rates.cacheWrite1h ?? cacheWrite5mRate;
  if (![
    inputRate,
    outputRate,
    cacheReadRate,
    cacheWrite5mRate,
    cacheWrite1hRate
  ].every(Number.isSafeInteger)) {
    return null;
  }
  return {
    estimatedCostMicros: componentCostMicros(uncachedInput, inputRate) + componentCostMicros(cacheRead, cacheReadRate) + componentCostMicros(cacheWrite5m, cacheWrite5mRate) + componentCostMicros(cacheWrite1h, cacheWrite1hRate) + componentCostMicros(output, outputRate),
    currency: "USD",
    pricingVersion: PRICING_VERSION,
    canonicalModel: price.canonical,
    provider: price.provider || provider,
    pricingConfidence: splitProvided || cacheWrite === 0 ? "catalog_exact" : "cache_ttl_assumed_5m",
    longContext
  };
}
function usageTotal(usage) {
  const cacheWriteSplit = numberValue(usage["cache_creation.ephemeral_5m_input_tokens"]) + numberValue(usage["cache_creation.ephemeral_1h_input_tokens"]);
  return numberValue(usage.input_tokens) + numberValue(usage.output_tokens) + numberValue(usage.cache_read_input_tokens) + Math.max(numberValue(usage.cache_creation_input_tokens), cacheWriteSplit);
}
function claudeCacheWriteUsage(usage) {
  const total = numberValue(usage.cache_creation_input_tokens);
  const cacheWrite5mTokens = numberValue(
    usage["cache_creation.ephemeral_5m_input_tokens"]
  );
  const cacheWrite1hTokens = numberValue(
    usage["cache_creation.ephemeral_1h_input_tokens"]
  );
  const splitTotal = cacheWrite5mTokens + cacheWrite1hTokens;
  return {
    cacheWrite5mTokens: splitTotal > 0 ? cacheWrite5mTokens : total,
    cacheWrite1hTokens: splitTotal > 0 ? cacheWrite1hTokens : 0,
    cacheWriteTokens: splitTotal > 0 ? splitTotal : total
  };
}
function inferProvider(model, fallback = "") {
  const value = `${model} ${fallback}`.toLowerCase();
  if (value.includes("claude") || value.includes("anthropic")) return "Anthropic";
  if (value.includes("gemini") || value.includes("google")) return "Google";
  if (value.includes("deepseek")) return "DeepSeek";
  if (value.includes("glm") || value.includes("zhipu")) return "\u667A\u8C31AI";
  if (value.includes("kimi") || value.includes("moonshot")) return "\u6708\u4E4B\u6697\u9762";
  if (value.includes("hunyuan") || value.includes("tencent")) return "\u817E\u8BAF\u6DF7\u5143";
  if (value.includes("qwen") || value.includes("dashscope")) return "\u963F\u91CC\u901A\u4E49";
  if (value.includes("doubao") || value.includes("volc")) return "\u5B57\u8282\u8C46\u5305";
  if (value.includes("gpt") || value.includes("openai") || value.includes("codex") || /^o\d/.test(value)) {
    return "OpenAI";
  }
  return fallback || "\u672A\u77E5\u670D\u52A1\u5546";
}
function projectedPath(item) {
  const parts = item.stack.map((entry) => entry.key).filter((key) => typeof key === "string" || typeof key === "number");
  if (typeof item.key === "string" || typeof item.key === "number") {
    parts.push(item.key);
  }
  return parts.join(".");
}
function hasNonWhitespace(buffer) {
  for (const byte of buffer) {
    if (byte !== 9 && byte !== 13 && byte !== 32) {
      return true;
    }
  }
  return false;
}
async function* zstdFrameChunks(input) {
  const source = input[Symbol.asyncIterator]();
  let pending = Buffer.alloc(0);
  async function refill() {
    if (pending.length > 0) return true;
    const { value, done } = await source.next();
    if (done) return false;
    pending = value;
    return true;
  }
  function take(length) {
    const part = pending.subarray(0, length);
    pending = pending.subarray(part.length);
    return part;
  }
  async function header(length, allowEof = false) {
    if (length <= pending.length) return take(length);
    const bytes = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      if (!await refill()) {
        if (allowEof && offset === 0) return null;
        throw new Error("\u538B\u7F29\u5E27\u4E0D\u5B8C\u6574");
      }
      offset += take(length - offset).copy(bytes, offset);
    }
    return bytes;
  }
  async function* payload(length) {
    while (length > 0) {
      if (!await refill()) throw new Error("\u538B\u7F29\u5E27\u4E0D\u5B8C\u6574");
      const part = take(length);
      yield part;
      length -= part.length;
    }
  }
  let sawFrame = false;
  for (let magic = await header(4, true); magic; magic = await header(4, true)) {
    const magicNumber = magic.readUInt32LE();
    if ((magicNumber & 4294967280) === 407710288) {
      const size = await header(4);
      yield magic;
      yield size;
      yield* payload(size.readUInt32LE());
      continue;
    }
    if (magicNumber !== 4247762216) throw new Error("\u538B\u7F29\u5E27\u5934\u65E0\u6548");
    sawFrame = true;
    const descriptor = await header(1);
    const singleSegment = Boolean(descriptor[0] & 32);
    const hasChecksum = Boolean(descriptor[0] & 4);
    const dictionarySize = [0, 1, 2, 4][descriptor[0] & 3];
    const sizeFlag = descriptor[0] >>> 6;
    const contentSize = sizeFlag === 0 ? Number(singleSegment) : 1 << sizeFlag;
    yield magic;
    yield descriptor;
    yield await header(Number(!singleSegment) + dictionarySize + contentSize);
    let lastBlock;
    do {
      const blockHeader = await header(3);
      const block = blockHeader.readUIntLE(0, 3);
      const blockType = block >>> 1 & 3;
      if (blockType === 3) throw new Error("\u538B\u7F29\u5757\u5934\u65E0\u6548");
      lastBlock = Boolean(block & 1);
      yield blockHeader;
      yield* payload(blockType === 1 ? 1 : block >>> 3);
    } while (!lastBlock);
    if (hasChecksum) yield await header(4);
  }
  if (!sawFrame) throw new Error("\u6CA1\u6709\u627E\u5230\u538B\u7F29\u5E27");
}
function requireZstdSupport() {
  if (typeof zlib3.createZstdDecompress !== "function") {
    throw new Error(`\u5F53\u524D Node.js ${process.version} \u4E0D\u652F\u6301\u8BFB\u53D6 Codex .jsonl.zst \u65E5\u5FD7\uFF0C\u8BF7\u5347\u7EA7 Node.js`);
  }
}
async function readProjectedJsonLines(filePath, paths, visitor) {
  const compressed = filePath.endsWith(CODEX_COMPRESSED_SUFFIX);
  let parser = null;
  let projection = null;
  let recordBytes = 0;
  let recordInvalid = false;
  let recordLimitExceeded = false;
  let depth = 0;
  function beginRecord() {
    projection = /* @__PURE__ */ Object.create(null);
    parser = new JSONParser({
      paths,
      keepStack: false,
      stringBufferSize: 64 * 1024,
      numberBufferSize: 64
    });
    parser.onToken = ({ token, value, partial }) => {
      if (partial) return;
      if (token === tokenType_default.LEFT_BRACE || token === tokenType_default.LEFT_BRACKET) {
        depth += 1;
        if (depth > MAX_JSON_DEPTH) {
          recordLimitExceeded = true;
          throw new Error("JSON \u8BB0\u5F55\u5D4C\u5957\u8FC7\u6DF1");
        }
      } else if (token === tokenType_default.RIGHT_BRACE || token === tokenType_default.RIGHT_BRACKET) {
        depth = Math.max(0, depth - 1);
      } else if (token === tokenType_default.STRING && typeof value === "string" && value.length > MAX_JSON_STRING_LENGTH) {
        recordLimitExceeded = true;
        throw new Error("JSON \u5B57\u7B26\u4E32\u8D85\u8FC7\u5B89\u5168\u4E0A\u9650");
      }
    };
    parser.onValue = (item) => {
      const key = projectedPath(item);
      if (!key) return;
      if (typeof item.value === "string" && item.value.length > MAX_PROJECTED_STRING_LENGTH) {
        return;
      }
      if (typeof item.value === "string" || typeof item.value === "number" || typeof item.value === "boolean" || item.value === null) {
        projection[key] = item.value;
      }
    };
  }
  async function finishRecord() {
    if (parser && !recordInvalid) {
      try {
        if (!parser.isEnded) parser.end();
      } catch {
        recordInvalid = true;
      }
    }
    if (recordInvalid && compressed) {
      const type = projection?.type;
      const subtype = projection?.["payload.type"];
      const canSkipOversizedContent = recordLimitExceeded && typeof type === "string" && type !== "session_meta" && type !== "turn_context" && (type !== "event_msg" || typeof subtype === "string" && !["token_count", "task_started", "turn_started"].includes(subtype));
      if (!canSkipOversizedContent) {
        const recordKind = ["session_meta", "turn_context", "event_msg"].includes(type) ? type : "\u672A\u77E5\u7C7B\u578B";
        throw new Error(recordLimitExceeded ? `JSONL ${recordKind} \u8BB0\u5F55\u8D85\u8FC7\u5B89\u5168\u8BFB\u53D6\u4E0A\u9650` : "JSONL \u8BB0\u5F55\u4E0D\u5B8C\u6574");
      }
      await visitor({ type, timestamp: projection.timestamp });
    }
    if (parser && !recordInvalid) await visitor(projection);
    parser = null;
    projection = null;
    recordBytes = 0;
    recordInvalid = false;
    recordLimitExceeded = false;
    depth = 0;
  }
  function feed(segment) {
    recordBytes += segment.length;
    if (recordBytes > MAX_JSONL_RECORD_BYTES) {
      recordLimitExceeded = true;
      recordInvalid = true;
      parser = null;
      return;
    }
    if (recordInvalid || segment.length === 0) return;
    if (!parser) {
      if (!hasNonWhitespace(segment)) return;
      beginRecord();
    }
    if (parser.isEnded) {
      if (hasNonWhitespace(segment)) {
        recordInvalid = true;
      }
      return;
    }
    try {
      parser.write(segment);
    } catch {
      recordInvalid = true;
      parser = null;
    }
  }
  async function readRecords(input) {
    for await (const chunk of input) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      let offset = 0;
      for (let index = 0; index < buffer.length; index += 1) {
        if (buffer[index] !== 10) continue;
        feed(buffer.subarray(offset, index));
        await finishRecord();
        offset = index + 1;
      }
      if (offset < buffer.length) {
        feed(buffer.subarray(offset));
      }
    }
    await finishRecord();
  }
  if (!compressed) {
    await readRecords(createReadStream2(filePath));
    return;
  }
  requireZstdSupport();
  try {
    await pipeline2(createReadStream2(filePath), zstdFrameChunks, zlib3.createZstdDecompress(), readRecords);
  } catch (error) {
    throw new Error(`\u65E0\u6CD5\u5B8C\u6574\u8BFB\u53D6 Codex .jsonl.zst \u65E5\u5FD7\uFF08${error.code || error.message}\uFF09`, { cause: error });
  }
}
function projectedUsage(record, prefix, fieldNames) {
  const usage = {};
  let found = false;
  for (const fieldName of fieldNames) {
    const key = `${prefix}.${fieldName}`;
    if (Object.hasOwn(record, key)) {
      usage[fieldName] = record[key];
      found = true;
    }
  }
  return found ? usage : null;
}
async function parseCodexFile(filePath) {
  let sessionId = path4.basename(filePath).replace(CODEX_LOG_SUFFIX, "");
  let startedAt = null;
  let endedAt = null;
  let model = "unknown";
  let modelProvider = "";
  let usage = null;
  let estimatedCostMicros = 0;
  let hasPricedUsage = false;
  let hasUnpricedUsage = false;
  let sessionMetaSeen = false;
  const cumulativeUsageSignatures = /* @__PURE__ */ new Set();
  await readProjectedJsonLines(filePath, CODEX_PROJECTION_PATHS, (record) => {
    const timestamp2 = typeof record.timestamp === "string" ? record.timestamp : null;
    if (timestamp2 && !startedAt) startedAt = timestamp2;
    if (timestamp2) endedAt = timestamp2;
    if (record.type === "session_meta") {
      if (sessionMetaSeen) return;
      sessionMetaSeen = true;
      if (typeof record["payload.id"] === "string") {
        sessionId = record["payload.id"];
      }
      if (typeof record["payload.model_provider"] === "string") {
        modelProvider = record["payload.model_provider"];
      }
      return;
    }
    if (record.type === "turn_context" && typeof record["payload.model"] === "string") {
      model = record["payload.model"];
      return;
    }
    if (record.type === "event_msg" && record["payload.type"] === "token_count") {
      if (typeof record["payload.info.model"] === "string") {
        model = record["payload.info.model"];
      }
      const total = projectedUsage(
        record,
        "payload.info.total_token_usage",
        [
          "input_tokens",
          "cached_input_tokens",
          "cache_write_input_tokens",
          "output_tokens",
          "reasoning_output_tokens",
          "total_tokens"
        ]
      );
      if (total) {
        usage = total;
        const signature = [
          numberValue(total.input_tokens),
          numberValue(total.cached_input_tokens),
          numberValue(total.cache_write_input_tokens),
          numberValue(total.output_tokens),
          numberValue(total.total_tokens)
        ].join(":");
        if (!cumulativeUsageSignatures.has(signature)) {
          cumulativeUsageSignatures.add(signature);
          const last = projectedUsage(record, "payload.info.last_token_usage", [
            "input_tokens",
            "cached_input_tokens",
            "cache_write_input_tokens",
            "output_tokens"
          ]) || total;
          const priced = estimateApiCost({
            provider: inferProvider(model, modelProvider),
            model,
            inputTokens: last.input_tokens,
            outputTokens: last.output_tokens,
            cacheReadTokens: last.cached_input_tokens,
            cacheWriteTokens: last.cache_write_input_tokens
          });
          if (priced) {
            hasPricedUsage = true;
            estimatedCostMicros += priced.estimatedCostMicros;
          } else {
            hasUnpricedUsage = true;
          }
        }
      }
    }
  });
  if (!usage || !startedAt) return null;
  const inputTokens = numberValue(usage.input_tokens);
  const outputTokens = numberValue(usage.output_tokens);
  const cacheReadTokens = numberValue(usage.cached_input_tokens);
  const cacheWriteTokens = numberValue(usage.cache_write_input_tokens);
  const pricingCalculated = hasPricedUsage && !hasUnpricedUsage;
  return {
    eventId: sessionId,
    provider: inferProvider(model, modelProvider),
    source: "Codex",
    model,
    startedAt,
    endedAt,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens: numberValue(usage.reasoning_output_tokens),
    totalTokens: Math.max(
      numberValue(usage.total_tokens),
      inputTokens + outputTokens
    ),
    estimatedCostMicros: pricingCalculated ? estimatedCostMicros : 0,
    currency: "USD",
    pricingVersion: pricingCalculated ? PRICING_VERSION : "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION
  };
}
async function parseClaudeFile(filePath) {
  let sessionId = path4.basename(filePath, ".jsonl");
  let startedAt = null;
  let endedAt = null;
  let model = "unknown";
  const messages = /* @__PURE__ */ new Map();
  await readProjectedJsonLines(filePath, CLAUDE_PROJECTION_PATHS, (record) => {
    if (typeof record.sessionId === "string") sessionId = record.sessionId;
    const timestamp2 = typeof record.timestamp === "string" ? record.timestamp : null;
    if (timestamp2 && !startedAt) startedAt = timestamp2;
    if (timestamp2) endedAt = timestamp2;
    if (record.type !== "assistant") return;
    const usage = projectedUsage(record, "message.usage", [
      "input_tokens",
      "output_tokens",
      "cache_read_input_tokens",
      "cache_creation_input_tokens",
      "cache_creation.ephemeral_5m_input_tokens",
      "cache_creation.ephemeral_1h_input_tokens"
    ]);
    if (!usage) return;
    if (typeof record["message.model"] === "string" && record["message.model"] !== "<synthetic>") {
      model = record["message.model"];
    }
    const key = typeof record["message.id"] === "string" && record["message.id"] || typeof record.uuid === "string" && record.uuid || `${timestamp2 || "unknown"}-${messages.size}`;
    const previous = messages.get(key);
    if (!previous || usageTotal(usage) >= usageTotal(previous.usage)) {
      messages.set(key, { usage, model });
    }
  });
  if (messages.size === 0 || !startedAt) return null;
  const totals = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0
  };
  let estimatedCostMicros = 0;
  let pricingCalculated = true;
  for (const message of messages.values()) {
    const usage = message.usage;
    totals.inputTokens += numberValue(usage.input_tokens);
    totals.outputTokens += numberValue(usage.output_tokens);
    totals.cacheReadTokens += numberValue(usage.cache_read_input_tokens);
    const cacheWrites = claudeCacheWriteUsage(usage);
    totals.cacheWriteTokens += cacheWrites.cacheWriteTokens;
    totals.cacheWrite5mTokens += cacheWrites.cacheWrite5mTokens;
    totals.cacheWrite1hTokens += cacheWrites.cacheWrite1hTokens;
    const priced = estimateApiCost({
      provider: "Anthropic",
      model: message.model,
      inputTokens: numberValue(usage.input_tokens) + numberValue(usage.cache_read_input_tokens) + cacheWrites.cacheWriteTokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens,
      cacheWriteTokens: cacheWrites.cacheWriteTokens,
      cacheWrite5mTokens: cacheWrites.cacheWrite5mTokens,
      cacheWrite1hTokens: cacheWrites.cacheWrite1hTokens
    });
    if (priced) {
      estimatedCostMicros += priced.estimatedCostMicros;
    } else {
      pricingCalculated = false;
    }
  }
  const inputTokens = totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
  return {
    eventId: sessionId,
    provider: "Anthropic",
    source: "Claude Code",
    model,
    startedAt,
    endedAt,
    inputTokens,
    outputTokens: totals.outputTokens,
    cacheReadTokens: totals.cacheReadTokens,
    cacheWriteTokens: totals.cacheWriteTokens,
    cacheWrite5mTokens: totals.cacheWrite5mTokens,
    cacheWrite1hTokens: totals.cacheWrite1hTokens,
    reasoningTokens: 0,
    totalTokens: inputTokens + totals.outputTokens,
    estimatedCostMicros: pricingCalculated ? estimatedCostMicros : 0,
    currency: "USD",
    pricingVersion: pricingCalculated ? PRICING_VERSION : "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION
  };
}
function hermesTimestamp(value) {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value.replace(" ", "T").replace(",", "."));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
function parseHermesLogLine(line) {
  const match = HERMES_API_CALL_PATTERN.exec(String(line || ""));
  if (!match) return null;
  const startedAt = hermesTimestamp(match[1]);
  if (!startedAt) return null;
  const promptTokens = numberValue(match[5]);
  const outputTokens = numberValue(match[6]);
  const cacheReadTokens = Math.min(promptTokens, numberValue(match[8]));
  if (promptTokens + outputTokens <= 0) return null;
  return {
    sessionId: match[2],
    model: match[3],
    provider: inferProvider(match[3], match[4]),
    startedAt,
    inputTokens: promptTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    totalTokens: promptTokens + outputTokens
  };
}
async function parseHermesLogFile(filePath) {
  const records = [];
  let content = "";
  try {
    content = await readFile3(filePath, "utf8");
  } catch {
    return records;
  }
  for (const line of content.split(/\r?\n/)) {
    const record = parseHermesLogLine(line);
    if (record) records.push(record);
  }
  return records;
}
function aggregateHermesUsage(target, record) {
  target.calls += 1;
  target.inputTokens += Math.max(
    0,
    numberValue(record.inputTokens) - numberValue(record.cacheReadTokens) - numberValue(record.cacheWriteTokens)
  );
  target.outputTokens += numberValue(record.outputTokens);
  target.cacheReadTokens += numberValue(record.cacheReadTokens);
  target.cacheWriteTokens += numberValue(record.cacheWriteTokens);
  target.reasoningTokens += numberValue(record.reasoningTokens);
  target.totalTokens += numberValue(record.totalTokens);
}
function hermesUsageResidual(row, logged) {
  const inputTokens = Math.max(
    0,
    numberValue(row.input_tokens) - numberValue(logged?.inputTokens)
  );
  const outputTokens = Math.max(
    0,
    numberValue(row.output_tokens) - numberValue(logged?.outputTokens)
  );
  const cacheReadTokens = Math.max(
    0,
    numberValue(row.cache_read_tokens) - numberValue(logged?.cacheReadTokens)
  );
  const cacheWriteTokens = Math.max(
    0,
    numberValue(row.cache_write_tokens) - numberValue(logged?.cacheWriteTokens)
  );
  const reasoningTokens = Math.max(
    0,
    numberValue(row.reasoning_tokens) - numberValue(logged?.reasoningTokens)
  );
  const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
  return {
    inputTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheWrite5mTokens: cacheWriteTokens,
    cacheWrite1hTokens: 0,
    reasoningTokens,
    totalTokens
  };
}
async function readHermesUsageRows(dbPath) {
  if (!existsSync(dbPath)) return [];
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    return [];
  }
  let database;
  try {
    database = new DatabaseSync(dbPath, { readOnly: true });
    return database.prepare(
      `SELECT session_id, model, billing_provider, task, api_call_count,
                input_tokens, output_tokens, cache_read_tokens,
                cache_write_tokens, reasoning_tokens, first_seen, last_seen
           FROM session_model_usage
          WHERE model IS NOT NULL AND model != ''`
    ).all();
  } catch {
    return [];
  } finally {
    try {
      database?.close();
    } catch {
    }
  }
}
function hermesResidualTimestamp(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const parsed = new Date(number * 1e3);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
async function buildHermesUsageEvents({
  hermesLogFiles = [],
  hermesDatabaseFiles = []
} = {}) {
  const records = [];
  for (const filePath of hermesLogFiles) {
    records.push(...await parseHermesLogFile(filePath));
  }
  const loggedBySessionModel = /* @__PURE__ */ new Map();
  const buckets = /* @__PURE__ */ new Map();
  const seenLogRecords = /* @__PURE__ */ new Set();
  for (const record of records) {
    const recordKey = [
      record.sessionId,
      record.model,
      record.startedAt,
      record.inputTokens,
      record.outputTokens,
      record.cacheReadTokens,
      record.cacheWriteTokens
    ].join("\n");
    if (seenLogRecords.has(recordKey)) continue;
    seenLogRecords.add(recordKey);
    const key = `${record.sessionId}
${record.model}`;
    const logged = loggedBySessionModel.get(key) || {
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      totalTokens: 0
    };
    aggregateHermesUsage(logged, record);
    loggedBySessionModel.set(key, logged);
    addDailyUsage(
      buckets,
      {
        source: "Hermes",
        sessionId: record.sessionId,
        provider: record.provider,
        model: record.model
      },
      record.startedAt,
      record
    );
  }
  for (const dbPath of hermesDatabaseFiles) {
    for (const row of await readHermesUsageRows(dbPath)) {
      const model = String(row.model || "unknown");
      const sessionId = String(row.session_id || "unknown");
      const key = `${sessionId}
${model}`;
      const logged = loggedBySessionModel.get(key);
      const isAuxiliary = String(row.task || "") !== "";
      const usage = isAuxiliary ? hermesUsageResidual(row, null) : hermesUsageResidual(row, logged);
      const timestamp2 = hermesResidualTimestamp(row.last_seen) || hermesResidualTimestamp(row.first_seen);
      if (!timestamp2 || usage.totalTokens <= 0) continue;
      addDailyUsage(
        buckets,
        {
          source: "Hermes",
          sessionId,
          provider: inferProvider(model, row.billing_provider),
          model
        },
        timestamp2,
        usage
      );
    }
  }
  return finalizeDailyEvents(buckets);
}
function dateInShanghai(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = SHANGHAI_DATE_FORMAT.formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}
function normalizedUsageSnapshot(usage) {
  const inputTokens = numberValue(usage && usage.input_tokens);
  const outputTokens = numberValue(usage && usage.output_tokens);
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens: Math.min(
      inputTokens,
      numberValue(usage && usage.cached_input_tokens)
    ),
    cacheWriteTokens: Math.min(
      inputTokens,
      numberValue(usage && usage.cache_write_input_tokens)
    ),
    reasoningTokens: numberValue(usage && usage.reasoning_output_tokens),
    totalTokens: Math.max(
      numberValue(usage && usage.total_tokens),
      inputTokens + outputTokens
    )
  };
}
function usageDelta(current, previous) {
  const inputTokens = Math.max(
    0,
    current.inputTokens - previous.inputTokens
  );
  const outputTokens = Math.max(
    0,
    current.outputTokens - previous.outputTokens
  );
  const cacheReadTokens = Math.min(
    inputTokens,
    Math.max(0, current.cacheReadTokens - previous.cacheReadTokens)
  );
  const cacheWriteTokens = Math.min(
    Math.max(0, inputTokens - cacheReadTokens),
    Math.max(0, current.cacheWriteTokens - previous.cacheWriteTokens)
  );
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheWrite5mTokens: cacheWriteTokens,
    cacheWrite1hTokens: 0,
    reasoningTokens: Math.max(
      0,
      current.reasoningTokens - previous.reasoningTokens
    ),
    totalTokens: Math.max(
      inputTokens + outputTokens,
      current.totalTokens - previous.totalTokens
    )
  };
}
function dailyEventKey({ source, sessionId, date, model, pricingTier }) {
  return [source, sessionId, date, model, pricingTier].join("\n");
}
function addDailyUsage(buckets, identity2, timestamp2, usage) {
  const date = dateInShanghai(timestamp2);
  if (!date || usage.totalTokens <= 0) return;
  const priced = estimateApiCost({
    provider: identity2.provider,
    model: identity2.model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    cacheWrite5mTokens: usage.cacheWrite5mTokens,
    cacheWrite1hTokens: usage.cacheWrite1hTokens
  });
  const pricingTier = priced?.longContext ? "long_context" : "standard";
  const key = dailyEventKey({ ...identity2, date, pricingTier });
  const existing = buckets.get(key) || {
    ...identity2,
    date,
    pricingTier,
    startedAt: timestamp2,
    endedAt: timestamp2,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    estimatedCostMicros: 0,
    hasPricedUsage: false,
    hasUnpricedUsage: false
  };
  existing.startedAt = earliestIso(existing.startedAt, timestamp2);
  existing.endedAt = latestIso(existing.endedAt, timestamp2);
  for (const field of [
    "inputTokens",
    "outputTokens",
    "cacheReadTokens",
    "cacheWriteTokens",
    "cacheWrite5mTokens",
    "cacheWrite1hTokens",
    "reasoningTokens",
    "totalTokens"
  ]) {
    existing[field] += numberValue(usage[field]);
  }
  if (priced) {
    existing.hasPricedUsage = true;
    existing.estimatedCostMicros += priced.estimatedCostMicros;
  } else {
    existing.hasUnpricedUsage = true;
  }
  buckets.set(key, existing);
}
function finalizeDailyEvents(buckets) {
  return Array.from(buckets.values()).map((bucket) => {
    const pricingCalculated = bucket.hasPricedUsage && !bucket.hasUnpricedUsage;
    const eventHash = createHash3("sha256").update(
      dailyEventKey({
        source: bucket.source,
        sessionId: bucket.sessionId,
        date: bucket.date,
        model: bucket.model,
        pricingTier: bucket.pricingTier
      }),
      "utf8"
    ).digest("hex");
    return {
      eventId: `daily_${eventHash}`,
      provider: bucket.provider,
      source: bucket.source,
      model: bucket.model,
      pricingTier: bucket.pricingTier,
      startedAt: bucket.startedAt,
      endedAt: bucket.endedAt,
      inputTokens: bucket.inputTokens,
      outputTokens: bucket.outputTokens,
      cacheReadTokens: bucket.cacheReadTokens,
      cacheWriteTokens: bucket.cacheWriteTokens,
      cacheWrite5mTokens: bucket.cacheWrite5mTokens,
      cacheWrite1hTokens: bucket.cacheWrite1hTokens,
      reasoningTokens: bucket.reasoningTokens,
      totalTokens: Math.max(
        bucket.totalTokens,
        bucket.inputTokens + bucket.outputTokens
      ),
      estimatedCostMicros: pricingCalculated ? bucket.estimatedCostMicros : 0,
      currency: "USD",
      pricingVersion: pricingCalculated ? PRICING_VERSION : "not_calculated",
      confidence: "local_structured_daily",
      collectorVersion: VERSION
    };
  }).sort(
    (left, right) => left.startedAt.localeCompare(right.startedAt) || left.eventId.localeCompare(right.eventId)
  );
}
async function readCodexUsagePoints(filePath) {
  let sessionId = path4.basename(filePath).replace(CODEX_LOG_SUFFIX, "");
  let model = "unknown";
  let modelProvider = "";
  let forkedFromId = null;
  let parentThreadId = null;
  let sessionStartedAtMs = null;
  let isSubagent = false;
  let sessionMetaCount = 0;
  let parsedRecordCount = 0;
  let rawTokenCount = 0;
  let logicalTimestamp = Number.NEGATIVE_INFINITY;
  let firstTaskBoundary = null;
  let ownTaskBoundary = null;
  const taskBoundaries = [];
  const points = [];
  await readProjectedJsonLines(filePath, CODEX_PROJECTION_PATHS, (record) => {
    parsedRecordCount += 1;
    const recordTimestampMs = timestampMs(record.timestamp);
    if (recordTimestampMs !== null) {
      logicalTimestamp = Math.max(logicalTimestamp, recordTimestampMs);
    }
    if (record.type === "session_meta") {
      sessionMetaCount += 1;
      if (sessionMetaCount === 1) {
        if (typeof record["payload.id"] === "string") {
          sessionId = record["payload.id"];
        }
        if (typeof record["payload.model_provider"] === "string") {
          modelProvider = record["payload.model_provider"];
        }
        forkedFromId = typeof record["payload.forked_from_id"] === "string" ? record["payload.forked_from_id"] : null;
        parentThreadId = [
          record["payload.parent_thread_id"],
          record["payload.source.subagent.thread_spawn.parent_thread_id"],
          record["payload.source.subagent.parent_thread_id"]
        ].find((value) => typeof value === "string" && value) || null;
        const source = record["payload.source"];
        isSubagent = record["payload.thread_source"] === "subagent" || source === "subagent" || Boolean(parentThreadId);
        sessionStartedAtMs = timestampMs(record["payload.timestamp"]) ?? recordTimestampMs;
      }
      return;
    }
    if (record.type === "turn_context" && typeof record["payload.model"] === "string") {
      model = record["payload.model"];
      return;
    }
    if (record.type === "event_msg" && ["task_started", "turn_started"].includes(record["payload.type"])) {
      const boundary = {
        recordIndex: parsedRecordCount,
        rawTokenCount,
        startedAtMs: epochMs(record["payload.started_at"])
      };
      taskBoundaries.push(boundary);
      firstTaskBoundary ||= boundary;
      if (sessionStartedAtMs !== null && boundary.startedAtMs !== null && Math.abs(boundary.startedAtMs - sessionStartedAtMs) <= 5e3) {
        ownTaskBoundary = boundary;
      }
      return;
    }
    if (record.type !== "event_msg" || record["payload.type"] !== "token_count" || typeof record.timestamp !== "string") {
      return;
    }
    rawTokenCount += 1;
    if (typeof record["payload.info.model"] === "string") {
      model = record["payload.info.model"];
    }
    const cumulativeUsage = projectedUsage(
      record,
      "payload.info.total_token_usage",
      [
        "input_tokens",
        "cached_input_tokens",
        "cache_write_input_tokens",
        "output_tokens",
        "reasoning_output_tokens",
        "total_tokens"
      ]
    );
    if (!cumulativeUsage) return;
    const lastUsage = projectedUsage(
      record,
      "payload.info.last_token_usage",
      [
        "input_tokens",
        "cached_input_tokens",
        "cache_write_input_tokens",
        "output_tokens",
        "reasoning_output_tokens",
        "total_tokens"
      ]
    );
    points.push({
      timestamp: record.timestamp,
      model,
      provider: inferProvider(model, modelProvider),
      usage: normalizedUsageSnapshot(cumulativeUsage),
      lastUsage: lastUsage ? normalizedUsageSnapshot(lastUsage) : null,
      fingerprint: codexTokenFingerprint(record),
      rawTokenIndex: rawTokenCount,
      recordIndex: parsedRecordCount,
      logicalTimestamp: logicalTimestamp === Number.NEGATIVE_INFINITY ? Number.POSITIVE_INFINITY : logicalTimestamp
    });
  });
  return {
    filePath,
    sessionId,
    forkedFromId,
    parentThreadId,
    sessionStartedAtMs,
    isSubagent,
    sessionMetaCount,
    parsedRecordCount,
    rawTokenCount,
    tokenTimes: points.map((point) => point.logicalTimestamp),
    tokenFingerprints: points.map((point) => point.fingerprint),
    taskBoundaries,
    firstTaskBoundary,
    ownTaskBoundary,
    points
  };
}
function timestampMs(value) {
  if (typeof value !== "string" || !value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function epochMs(value) {
  const numeric = typeof value === "string" && value.trim() ? Number(value) : value;
  if (!Number.isFinite(numeric)) return null;
  return numeric < 1e12 ? numeric * 1e3 : numeric;
}
function codexTokenFingerprint(record) {
  const fields2 = [
    "payload.info.model",
    "payload.model",
    "payload.info.total_token_usage.input_tokens",
    "payload.info.total_token_usage.cached_input_tokens",
    "payload.info.total_token_usage.cache_write_input_tokens",
    "payload.info.total_token_usage.output_tokens",
    "payload.info.total_token_usage.reasoning_output_tokens",
    "payload.info.total_token_usage.total_tokens",
    "payload.info.last_token_usage.input_tokens",
    "payload.info.last_token_usage.cached_input_tokens",
    "payload.info.last_token_usage.cache_write_input_tokens",
    "payload.info.last_token_usage.output_tokens",
    "payload.info.last_token_usage.reasoning_output_tokens",
    "payload.info.last_token_usage.total_tokens"
  ];
  return createHash3("sha256").update(
    fields2.map(
      (field) => Object.hasOwn(record, field) ? JSON.stringify(record[field]) : ""
    ).join("\n"),
    "utf8"
  ).digest("base64url").slice(0, 20);
}
function upperBound(sorted, target) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = low + (high - low >> 1);
    if (sorted[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}
function longestReplayPrefix(child, parent) {
  if (child.length === 0 || parent.length === 0) return 0;
  const prefix = new Array(child.length).fill(0);
  for (let index = 1, matched2 = 0; index < child.length; index += 1) {
    while (matched2 > 0 && child[index] !== child[matched2]) {
      matched2 = prefix[matched2 - 1];
    }
    if (child[index] === child[matched2]) matched2 += 1;
    prefix[index] = matched2;
  }
  let matched = 0;
  for (let index = 0; index < parent.length; index += 1) {
    while (matched > 0 && parent[index] !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (parent[index] === child[matched]) matched += 1;
    if (matched === child.length && index < parent.length - 1) {
      matched = prefix[matched - 1];
    }
  }
  return matched;
}
function longestPartialReplayPrefix(child, parent) {
  if (child.length === 0 || parent.length === 0) return 0;
  const prefix = new Array(child.length).fill(0);
  for (let index = 1, matched2 = 0; index < child.length; index += 1) {
    while (matched2 > 0 && child[index] !== child[matched2]) {
      matched2 = prefix[matched2 - 1];
    }
    if (child[index] === child[matched2]) matched2 += 1;
    prefix[index] = matched2;
  }
  let matched = 0;
  let longest = 0;
  for (const fingerprint of parent) {
    while (matched > 0 && fingerprint !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (fingerprint === child[matched]) matched += 1;
    longest = Math.max(longest, matched);
    if (matched === child.length) matched = prefix[matched - 1];
  }
  return longest;
}
function codexReplayBoundary(rollout, sessionsById) {
  const parentId = rollout.forkedFromId || (rollout.isSubagent ? rollout.parentThreadId : null);
  const parent = parentId ? sessionsById.get(parentId) : null;
  const parentAtSpawn = parent && rollout.sessionStartedAtMs !== null ? upperBound(parent.tokenTimes, rollout.sessionStartedAtMs) : 0;
  const parentSnapshot = parent ? parent.tokenFingerprints.slice(0, parentAtSpawn) : [];
  const replayTokenCount = longestReplayPrefix(
    rollout.tokenFingerprints,
    parentSnapshot
  );
  const partialReplayTokenCount = rollout.isSubagent ? longestPartialReplayPrefix(
    rollout.tokenFingerprints,
    parentSnapshot
  ) : 0;
  if (rollout.isSubagent) {
    const matchedBoundary = replayTokenCount > 0 ? rollout.taskBoundaries.filter(
      (boundary) => boundary.rawTokenCount === replayTokenCount && boundary.startedAtMs !== null && rollout.sessionStartedAtMs !== null && boundary.startedAtMs >= Math.floor(rollout.sessionStartedAtMs / 1e3) * 1e3
    ).at(-1) || null : null;
    const direct = matchedBoundary || rollout.ownTaskBoundary || (rollout.sessionMetaCount === 1 && !rollout.forkedFromId ? rollout.firstTaskBoundary : null);
    return {
      rawTokenCount: Math.max(
        replayTokenCount,
        partialReplayTokenCount,
        direct?.rawTokenCount || 0
      ),
      recordIndex: direct?.recordIndex ?? null
    };
  }
  return {
    rawTokenCount: rollout.forkedFromId ? replayTokenCount : 0,
    recordIndex: null
  };
}
async function readClaudeUsagePoints(filePath) {
  let sessionId = path4.basename(filePath, ".jsonl");
  const points = [];
  await readProjectedJsonLines(filePath, CLAUDE_PROJECTION_PATHS, (record) => {
    if (typeof record.sessionId === "string") {
      sessionId = record.sessionId;
    }
    if (record.type !== "assistant" || typeof record.timestamp !== "string") {
      return;
    }
    const usage = projectedUsage(record, "message.usage", [
      "input_tokens",
      "output_tokens",
      "cache_read_input_tokens",
      "cache_creation_input_tokens",
      "cache_creation.ephemeral_5m_input_tokens",
      "cache_creation.ephemeral_1h_input_tokens"
    ]);
    if (!usage) return;
    const model = typeof record["message.model"] === "string" && record["message.model"] !== "<synthetic>" ? record["message.model"] : "unknown";
    const cacheReadTokens = numberValue(usage.cache_read_input_tokens);
    const cacheWrites = claudeCacheWriteUsage(usage);
    const cacheWriteTokens = cacheWrites.cacheWriteTokens;
    const uncachedInputTokens = numberValue(usage.input_tokens);
    const inputTokens = uncachedInputTokens + cacheReadTokens + cacheWriteTokens;
    const outputTokens = numberValue(usage.output_tokens);
    points.push({
      sessionId,
      messageId: typeof record["message.id"] === "string" && record["message.id"] || typeof record.uuid === "string" && record.uuid || `${record.timestamp}-${points.length}`,
      timestamp: record.timestamp,
      model,
      provider: "Anthropic",
      usage: {
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        cacheWrite5mTokens: cacheWrites.cacheWrite5mTokens,
        cacheWrite1hTokens: cacheWrites.cacheWrite1hTokens,
        reasoningTokens: 0,
        totalTokens: inputTokens + outputTokens
      }
    });
  });
  return points;
}
async function buildDailyUsageEvents({
  codexFiles = [],
  claudeFiles = [],
  hermesLogFiles = [],
  hermesDatabaseFiles = []
} = {}) {
  const buckets = /* @__PURE__ */ new Map();
  const codexSessions = /* @__PURE__ */ new Map();
  for (const filePath of codexFiles) {
    const rollout = await readCodexUsagePoints(filePath);
    const previous = codexSessions.get(rollout.sessionId);
    const completeness = previous && (rollout.parsedRecordCount - previous.parsedRecordCount || rollout.rawTokenCount - previous.rawTokenCount || rollout.points.length - previous.points.length);
    if (!previous || completeness > 0) {
      codexSessions.set(rollout.sessionId, rollout);
    }
  }
  for (const [sessionId, rollout] of codexSessions) {
    const boundary = codexReplayBoundary(rollout, codexSessions);
    let previous = null;
    let previousCumulativeTotal = null;
    for (const point of rollout.points) {
      const isReplay = point.rawTokenIndex <= boundary.rawTokenCount || boundary.recordIndex !== null && point.recordIndex < boundary.recordIndex;
      const duplicateEmission = point.usage.totalTokens > 0 && point.usage.totalTokens === previousCumulativeTotal;
      let incremental = point.lastUsage;
      if (!incremental) {
        if (!previous) {
          incremental = point.usage;
        } else if (point.usage.totalTokens > previous.totalTokens) {
          incremental = usageDelta(point.usage, previous);
        } else if (point.usage.totalTokens < previous.totalTokens) {
          incremental = point.usage;
        }
      }
      previous = point.usage;
      previousCumulativeTotal = point.usage.totalTokens;
      if (isReplay || duplicateEmission || !incremental || incremental.totalTokens <= 0) {
        continue;
      }
      addDailyUsage(
        buckets,
        {
          source: "Codex",
          sessionId,
          provider: point.provider,
          model: point.model
        },
        point.timestamp,
        incremental
      );
    }
  }
  const claudeMessages = /* @__PURE__ */ new Map();
  for (const filePath of claudeFiles) {
    for (const point of await readClaudeUsagePoints(filePath)) {
      const key = `${point.sessionId}
${point.messageId}`;
      const previous = claudeMessages.get(key);
      if (!previous || point.usage.totalTokens > previous.usage.totalTokens || point.usage.totalTokens === previous.usage.totalTokens && Date.parse(point.timestamp) < Date.parse(previous.timestamp)) {
        claudeMessages.set(key, point);
      }
    }
  }
  for (const point of claudeMessages.values()) {
    addDailyUsage(
      buckets,
      {
        source: "Claude Code",
        sessionId: point.sessionId,
        provider: point.provider,
        model: point.model
      },
      point.timestamp,
      point.usage
    );
  }
  const events = finalizeDailyEvents(buckets);
  const hermesEvents = await buildHermesUsageEvents({
    hermesLogFiles,
    hermesDatabaseFiles
  });
  return [...events, ...hermesEvents].sort(
    (left, right) => left.startedAt.localeCompare(right.startedAt) || left.eventId.localeCompare(right.eventId)
  );
}
async function listFilesMatching(root, predicate) {
  const result = [];
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    let entries;
    try {
      entries = await readdir3(current, { withFileTypes: true });
    } catch (error) {
      if (current === root && error.code === "ENOENT") continue;
      throw new Error(`\u65E0\u6CD5\u5B8C\u6574\u626B\u63CF\u65E5\u5FD7\u76EE\u5F55\uFF08${error.code || "\u8BFB\u53D6\u5931\u8D25"}\uFF09`, { cause: error });
    }
    for (const entry of entries) {
      const fullPath = path4.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.isFile() && predicate(entry.name, fullPath)) {
        result.push(fullPath);
      }
    }
  }
  return result;
}
async function listHermesLogFiles() {
  const roots = [
    path4.join(HOME_DIR, ".hermes", "logs"),
    path4.join(HOME_DIR, ".hermes", "profiles")
  ];
  const files = [];
  for (const root of roots) {
    files.push(
      ...await listFilesMatching(
        root,
        (name) => name === "agent.log" || /^agent\.log\.\d+$/.test(name)
      )
    );
  }
  return files;
}
async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await readFile3(filePath, "utf8"));
  } catch {
    return fallback;
  }
}
async function writePrivateJson(filePath, value) {
  await mkdir(path4.dirname(filePath), { recursive: true });
  await writeFile2(filePath, `${JSON.stringify(value, null, 2)}
`, {
    encoding: "utf8",
    mode: 384
  });
  if (process.platform !== "win32") {
    await chmod(filePath, 384);
  }
}
async function replacePrivateJson(filePath, value) {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writePrivateJson(temporary, value);
    await rename2(temporary, filePath);
  } finally {
    await rm2(temporary, { force: true });
  }
}
function isProcessRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}
async function removeEmptyRunLock() {
  try {
    await rmdir(RUN_LOCK_DIR);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return true;
    if (error.code === "ENOTEMPTY" || error.code === "EEXIST") return false;
    throw error;
  }
}
async function clearAbandonedRunLock() {
  const markers = await readdir3(RUN_LOCK_DIR).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!markers) return true;
  if (!markers.length && Date.now() - (await stat3(RUN_LOCK_DIR).catch(() => ({ mtimeMs: 0 }))).mtimeMs < 5e3) {
    return false;
  }
  for (const name of markers) {
    const match = /^(\d+)-[a-f0-9-]{36}$/.exec(name);
    if (!match || isProcessRunning(Number(match[1]))) return false;
    await rm2(path4.join(RUN_LOCK_DIR, name), { force: true });
  }
  return removeEmptyRunLock();
}
async function tryLockRun() {
  try {
    await mkdir(RUN_LOCK_DIR, { mode: 448 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (!await clearAbandonedRunLock()) return null;
    try {
      await mkdir(RUN_LOCK_DIR, { mode: 448 });
    } catch (retryError) {
      if (retryError.code === "EEXIST") return null;
      throw retryError;
    }
  }
  const name = `${process.pid}-${randomUUID()}`;
  const marker = path4.join(RUN_LOCK_DIR, name);
  await writeFile2(marker, "", { flag: "wx", mode: 384 });
  const markers = await readdir3(RUN_LOCK_DIR);
  if (markers.length === 1 && markers[0] === name) return marker;
  await rm2(marker, { force: true });
  await removeEmptyRunLock();
  return null;
}
async function withRunLock(task, { wait = false } = {}) {
  await mkdir(DATA_DIR, { recursive: true });
  const deadline = Date.now() + (wait ? 15e3 : 0);
  let marker = await tryLockRun();
  while (!marker && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    marker = await tryLockRun();
  }
  if (!marker) {
    console.log("A collector sync is already running.");
    if (wait) process.exitCode = 2;
    return;
  }
  try {
    await task();
  } finally {
    await rm2(marker, { force: true });
    await removeEmptyRunLock();
  }
}
async function fileSignature(filePath) {
  const metadata = await stat3(filePath);
  return `${metadata.size}:${Math.trunc(metadata.mtimeMs)}`;
}
function stateFileKey(sourceId, root, filePath) {
  const relativePath = path4.relative(root, filePath).split(path4.sep).join("/");
  const digest2 = createHash3("sha256").update(relativePath, "utf8").digest("hex");
  return `${sourceId}:${digest2}`;
}
function sessionStateKey(event2) {
  return createHash3("sha256").update(`${event2.source}
${event2.eventId}`, "utf8").digest("hex");
}
function earliestIso(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return Date.parse(left) <= Date.parse(right) ? left : right;
}
function latestIso(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return Date.parse(left) >= Date.parse(right) ? left : right;
}
function mergeUsageSnapshots(previous, incoming) {
  if (!previous) return { ...incoming };
  if (!incoming) return { ...previous };
  if (previous.source !== incoming.source || previous.eventId !== incoming.eventId) {
    throw new Error("\u4E0D\u80FD\u5408\u5E76\u4E0D\u540C\u4F1A\u8BDD\u7684\u7528\u91CF\u5FEB\u7167");
  }
  const previousTotal = numberValue(previous.totalTokens);
  const incomingTotal = numberValue(incoming.totalTokens);
  const previousEndedAt = Date.parse(previous.endedAt || previous.startedAt || "");
  const incomingEndedAt = Date.parse(incoming.endedAt || incoming.startedAt || "");
  const useIncoming = incomingTotal > previousTotal || incomingTotal === previousTotal && incomingEndedAt > previousEndedAt;
  const winner = useIncoming ? incoming : previous;
  return {
    ...winner,
    startedAt: earliestIso(previous.startedAt, incoming.startedAt),
    endedAt: latestIso(previous.endedAt, incoming.endedAt),
    collectorVersion: VERSION
  };
}
function usageSnapshotChanged(previous, next) {
  return JSON.stringify(previous || null) !== JSON.stringify(next || null);
}
var personalReaders = [
  [readNativeJson, ["Gemini CLI", "WorkBuddy", "CodeBuddy", "OpenClaw", "pi", "Cola"]],
  [readNativeSqlite, ["OpenCode", "DeepSeek Harness", "Devin"]],
  [readPersonalAntigravity, ["Antigravity"]]
];
var personalTools = new Set(personalReaders.flatMap(([, names]) => names));
async function personalDailyUsage(homeDir, previous = /* @__PURE__ */ new Map(), now = Date.now()) {
  const buckets = /* @__PURE__ */ new Map();
  const failed = /* @__PURE__ */ new Set();
  const antigravityIssues = {};
  let pendingArchives = 0;
  function onIssue(source, reason) {
    const key = source + "." + reason;
    antigravityIssues[key] = (antigravityIssues[key] || 0) + 1;
  }
  let files = 0;
  for (const [read, sources] of personalReaders) {
    const emit = (row) => {
      if (!sources.includes(row.source)) throw new Error("Unknown local source");
      const {
        source,
        startedAt,
        inputTokens,
        outputTokens,
        cacheReadTokens = 0,
        cacheWriteTokens = 0,
        reasoningTokens = 0
      } = row;
      const time = Date.parse(startedAt);
      if (!Number.isFinite(time) || time > now || time < Date.UTC(2020, 0) || ![
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        reasoningTokens,
        inputTokens + outputTokens
      ].every((n) => Number.isSafeInteger(n) && n >= 0)) {
        if (source === "Antigravity") onIssue("usage", "invalidCountersOrTime");
        failed.add(source);
        return;
      }
      const model = typeof row.model === "string" && /^[a-z0-9_. :/()+-]{1,96}$/i.test(row.model) && !/(^|[ :])(\/|[a-z]:\/|\.{1,2}\/)|\/\/|\.(?:jsonl?|sqlite|pem)\b|\b(?:sk-|AIza|Bearer )/i.test(row.model) ? row.model.trim() || "unknown" : "unknown";
      const readCount = Math.min(cacheReadTokens, inputTokens);
      const writeCount = Math.min(cacheWriteTokens, inputTokens - readCount);
      addDailyUsage(
        buckets,
        { source, model, provider: inferProvider(model), sessionId: "native-personal-v1" },
        new Date(time).toISOString(),
        {
          inputTokens,
          outputTokens,
          cacheReadTokens: readCount,
          cacheWriteTokens: writeCount,
          cacheWrite5mTokens: writeCount,
          cacheWrite1hTokens: 0,
          reasoningTokens: Math.min(reasoningTokens, outputTokens),
          totalTokens: inputTokens + outputTokens
        }
      );
    };
    try {
      const result = await read({ homeDir, now, emit, ...read === readPersonalAntigravity ? { onIssue } : {} });
      files += result.files;
      if (read === readPersonalAntigravity) pendingArchives = result.pendingArchives || 0;
      for (const name of result.failedSources) failed.add(sources.includes(name) ? name : sources[0]);
    } catch {
      if (read === readPersonalAntigravity) onIssue("usage", "scanFailed");
      for (const source of sources) failed.add(source);
    }
  }
  const events = /* @__PURE__ */ new Map();
  for (const [id, event2] of previous) if (personalTools.has(event2.source)) events.set(id, event2);
  for (const event2 of finalizeDailyEvents(buckets)) {
    const id = sessionStateKey(event2);
    events.set(id, mergeUsageSnapshots(events.get(id), event2));
  }
  return {
    events: [...events.values()],
    files,
    failedSources: [...failed].sort(),
    ...pendingArchives ? { pendingArchives } : {},
    ...Object.keys(antigravityIssues).length ? { antigravityIssues } : {}
  };
}
async function scanUsage({ ignoreState = false, personal = false, binding = "" } = {}) {
  const previousState = ignoreState ? { files: {} } : await readJson(STATE_PATH, { files: {} });
  const mustRebuild = ignoreState || binding && previousState.binding !== binding || previousState.stateVersion !== STATE_VERSION || previousState.pricingVersion !== PRICING_VERSION;
  const nextFiles = {};
  const previousSessions = !mustRebuild && previousState.sessions && typeof previousState.sessions === "object" ? previousState.sessions : {};
  const sessions = new Map(
    Object.entries(previousSessions).filter(
      ([key, event2]) => /^[a-f0-9]{64}$/.test(key) && event2 && typeof event2 === "object" && typeof event2.eventId === "string"
    )
  );
  const changedSessionKeys = /* @__PURE__ */ new Set();
  let logFiles = 0;
  let parsedFiles = 0;
  const hermesLogFiles = await listHermesLogFiles();
  const hermesDatabaseFiles = [
    path4.join(HOME_DIR, ".hermes", "state.db"),
    ...await listFilesMatching(
      path4.join(HOME_DIR, ".hermes", "profiles"),
      (name) => name === "state.db"
    )
  ].filter(
    (filePath, index, files) => existsSync(filePath) && files.indexOf(filePath) === index
  );
  const sources = [
    {
      id: "codex",
      kind: "codex",
      root: path4.join(HOME_DIR, ".codex", "sessions"),
      matches: (name) => CODEX_LOG_SUFFIX.test(name)
    },
    {
      id: "codex-archived",
      kind: "codex",
      root: path4.join(HOME_DIR, ".codex", "archived_sessions"),
      matches: (name) => CODEX_LOG_SUFFIX.test(name)
    },
    {
      id: "claude",
      kind: "claude",
      root: path4.join(HOME_DIR, ".claude", "projects"),
      matches: (name) => name.endsWith(".jsonl")
    },
    {
      id: "hermes-log",
      kind: "hermes-log",
      root: path4.join(HOME_DIR, ".hermes"),
      files: hermesLogFiles
    },
    {
      id: "hermes-db",
      kind: "hermes-db",
      root: path4.join(HOME_DIR, ".hermes"),
      files: hermesDatabaseFiles
    }
  ];
  let filesChanged = mustRebuild;
  let codexCompressedFiles = 0;
  const codexSignatures = /* @__PURE__ */ new Map();
  for (const source of sources) {
    source.files ||= await listFilesMatching(source.root, source.matches);
    logFiles += source.files.length;
    for (const filePath of source.files) {
      const signature = await fileSignature(filePath);
      if (source.kind === "codex") {
        codexSignatures.set(filePath, signature);
        if (filePath.endsWith(CODEX_COMPRESSED_SUFFIX)) codexCompressedFiles += 1;
      }
      const stateKey = stateFileKey(source.id, source.root, filePath);
      nextFiles[stateKey] = signature;
      if (previousState.files?.[stateKey] !== signature) {
        filesChanged = true;
      }
    }
  }
  const previousFileKeys = Object.keys(previousState.files || {});
  if (previousFileKeys.some((stateKey) => !Object.hasOwn(nextFiles, stateKey))) {
    filesChanged = true;
  }
  if (codexCompressedFiles > 0) requireZstdSupport();
  if (!codexSignatures.size && previousFileKeys.some((key) => /^codex(?:-archived)?:/.test(key))) {
    throw new Error("\u672C\u6B21\u672A\u627E\u5230\u4E0A\u6B21\u540C\u6B65\u7684 Codex \u65E5\u5FD7\uFF0C\u6682\u7F13\u5B8C\u6574\u6821\u6B63");
  }
  if (!filesChanged && !personal) {
    return {
      events: [],
      needsReconcile: false,
      nextFiles,
      sessions: Object.fromEntries(sessions),
      logFiles,
      parsedFiles,
      codexCompressedFiles
    };
  }
  const dailyEvents = filesChanged ? await buildDailyUsageEvents({
    codexFiles: [...codexSignatures.keys()],
    claudeFiles: sources.filter((source) => source.kind === "claude").flatMap((source) => source.files),
    hermesLogFiles,
    hermesDatabaseFiles
  }) : [...sessions.values()].filter((event2) => !personalTools.has(event2.source));
  let coverage;
  if (personal) {
    const extra = await personalDailyUsage(HOME_DIR, sessions);
    dailyEvents.push(...extra.events);
    const tokens = {};
    for (const event2 of dailyEvents) tokens[event2.source] = (tokens[event2.source] || 0) + event2.totalTokens;
    const { events: _events, ...diagnostics } = extra;
    coverage = { ...diagnostics, tokens, historyComplete: !extra.pendingArchives && !extra.failedSources.length };
  }
  for (const [filePath, signature] of codexSignatures) {
    const current = await fileSignature(filePath);
    if (current !== signature && (filePath.endsWith(CODEX_COMPRESSED_SUFFIX) || Number(current.split(":")[0]) <= Number(signature.split(":")[0]))) {
      throw new Error("\u626B\u63CF\u671F\u95F4 Codex \u65E5\u5FD7\u53D1\u751F\u53D8\u5316\uFF0C\u6682\u7F13\u5B8C\u6574\u6821\u6B63");
    }
  }
  parsedFiles = logFiles;
  const nextSessions = /* @__PURE__ */ new Map();
  for (const event2 of dailyEvents) {
    const key = sessionStateKey(event2);
    nextSessions.set(key, event2);
    if (mustRebuild || usageSnapshotChanged(sessions.get(key), event2)) {
      changedSessionKeys.add(key);
    }
  }
  return {
    events: dailyEvents,
    coverage,
    changedEvents: changedSessionKeys.size,
    needsReconcile: filesChanged || changedSessionKeys.size > 0,
    nextFiles,
    sessions: Object.fromEntries(nextSessions),
    logFiles,
    parsedFiles,
    codexCompressedFiles
  };
}
function optionValue(args, name, fallback = "") {
  const index = args.indexOf(name);
  return index >= 0 && typeof args[index + 1] === "string" ? args[index + 1] : fallback;
}
async function fetchJson(url, init, { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, attempts = 3 } = {}) {
  if (!ALLOWED_NETWORK_URLS.has(url)) {
    throw new Error("\u7F51\u7EDC\u76EE\u6807\u4E0D\u5728\u8BCD\u5143\u7528\u91CF\u56FA\u5B9A\u767D\u540D\u5355\u4E2D");
  }
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        redirect: "error",
        signal: controller.signal
      });
      const payload = await response.json();
      if (!response.ok || payload.ok !== true) {
        const message = payload?.error?.message || `\u670D\u52A1\u8FD4\u56DE HTTP ${response.status}`;
        throw new Error(message);
      }
      return payload.data;
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise(
          (resolve) => setTimeout(resolve, 1e3 * 2 ** attempt)
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error("\u7F51\u7EDC\u8BF7\u6C42\u5931\u8D25");
}
async function requestedAntigravityOptions(args, { repair = false } = {}) {
  const selectedSource = optionValue(args, "--antigravity-t3-profile");
  const scope = selectedSource === "default" ? "default" : void 0;
  const t3Profile = scope ? "" : selectedSource;
  const only = args.includes("--antigravity-only");
  const disabled = args.includes("--no-antigravity");
  const enabled = repair || Boolean(selectedSource) || only || args.includes("--antigravity");
  if (disabled && (enabled || args.includes("--antigravity-since"))) {
    throw new Error("Use --no-antigravity on its own to turn off Antigravity for this pairing.");
  }
  if (args.includes("--antigravity-t3-profile") && !scope) {
    if (!/^[a-f0-9]{64}$/.test(t3Profile) || !(await listAntigravityT3Profiles(HOME_DIR)).includes(t3Profile)) {
      throw new Error("Antigravity T3 instance not found. Use token-usage antigravity-profiles to list local instance IDs.");
    }
  }
  const requestedStart = optionValue(args, "--antigravity-since");
  const startTime = Date.parse(requestedStart);
  if (args.includes("--antigravity-since") && (!enabled || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(requestedStart) || !Number.isFinite(startTime) || startTime > Date.now())) {
    throw new Error("Enable Antigravity and provide a past ISO timestamp with a time zone, e.g. 2026-12-04T20:03:37+08:00.");
  }
  return { enabled, disabled, only, scope, t3Profile, since: requestedStart ? new Date(startTime).toISOString() : "" };
}
function isPaired(config) {
  return typeof config?.deviceToken === "string" && Boolean(config.deviceToken) && typeof config.deviceId === "string" && Boolean(config.deviceId);
}
function resolveAntigravityOptions(requested, prior = {}) {
  const enabled = !requested.disabled && (requested.enabled || prior.antigravity === true);
  const only = requested.only || prior.antigravityOnly === true;
  const scope = requested.scope || (requested.t3Profile ? void 0 : prior.antigravityScope);
  const t3Profile = scope === "default" ? "" : requested.t3Profile || prior.antigravityT3Profile;
  const since = requested.since || prior.antigravitySince;
  return {
    antigravity: enabled,
    ...only ? { antigravityOnly: true } : {},
    ...t3Profile ? { antigravityT3Profile: t3Profile } : {},
    ...scope === "default" ? { antigravityScope: scope } : {},
    ...since ? { antigravitySince: since } : {}
  };
}
async function pair(args) {
  const code = optionValue(args, "--code", args[0] || "");
  if (!code || code.startsWith("--")) throw new Error("Pairing code required. Use --code ABCD-EFGH.");
  const requested = await requestedAntigravityOptions(args);
  const existing = await readJson(CONFIG_PATH, null);
  const deviceId = typeof existing?.deviceId === "string" ? existing.deviceId : randomUUID();
  const data = await fetchJson(PAIR_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...isPaired(existing) ? { Authorization: `Bearer ${existing.deviceToken}` } : {}
    },
    body: JSON.stringify({
      pairCode: code,
      deviceId,
      deviceName: hostname(),
      platform: `${platform()}-${arch()}`,
      collectorVersion: VERSION
    })
  });
  if (typeof data?.deviceToken !== "string" || !data.deviceToken) {
    throw new Error("Pairing response did not include a device token.");
  }
  const prior = data.sameAccount === true && isPaired(existing) ? existing : void 0;
  if (!prior && requested.t3Profile) requested.only = true;
  await replacePrivateJson(CONFIG_PATH, {
    deviceId,
    deviceToken: data.deviceToken,
    pairedAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...resolveAntigravityOptions(requested, prior),
    ...args.includes("--personal") || prior?.personalSources ? { personalSources: true } : {}
  });
  console.log(`\u914D\u5BF9\u6210\u529F\uFF1A${hostname()} (${platform()}-${arch()})`);
}
async function enableAntigravity(args) {
  const existing = await readJson(CONFIG_PATH, null);
  if (!isPaired(existing)) {
    throw new Error("No existing device pairing found. Pair this device from the LexMet website first.");
  }
  const requested = await requestedAntigravityOptions(args, { repair: true });
  if (args.includes("--check")) return;
  const updated = { ...existing, ...resolveAntigravityOptions(requested, existing) };
  if (requested.scope === "default") delete updated.antigravityT3Profile;
  if (requested.t3Profile) delete updated.antigravityScope;
  if (JSON.stringify(updated) !== JSON.stringify(existing)) {
    const backup = `${CONFIG_PATH}.before-antigravity-repair`;
    await replacePrivateJson(backup, existing);
    await replacePrivateJson(CONFIG_PATH, updated);
  }
  console.log("Antigravity collection is enabled for the existing device pairing.");
  printAntigravityScope(updated);
}
async function chooseRepairSource(args) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || args.includes("--antigravity-t3-profile")) return args;
  const config = await readJson(CONFIG_PATH, {});
  if (config.antigravityT3Profile || config.antigravityScope === "default") return args;
  const { hasDefault, profiles, required } = await antigravitySourceSelection(HOME_DIR);
  if (!required) return args;
  const choices = profiles.map((id, index) => ({ id, name: `T3 ${index + 1} (${id.slice(0, 8)}...)` }));
  if (hasDefault) choices.unshift({ id: "default", name: "Desktop or CLI" });
  console.log("Select which Antigravity account to collect on this device.");
  choices.forEach(({ name }, index) => console.log(`  ${index + 1}. ${name}`));
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await input.question("Enter a number or press Enter to skip: ")).trim();
    const choice = /^\d+$/.test(answer) ? choices[Number(answer) - 1] : void 0;
    return choice ? [...args, "--antigravity-t3-profile", choice.id] : args;
  } finally {
    input.close();
  }
}
async function sendHeartbeat(config, { antigravityStatus: antigravityStatus2, antigravityScannedAt, antigravityQuota }) {
  return fetchJson(
    HEARTBEAT_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.deviceToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        collectorVersion: VERSION,
        antigravityStatus: antigravityStatus2,
        ...antigravityScannedAt ? { antigravityScannedAt } : {},
        ...antigravityQuota ? { antigravityQuota } : {}
      })
    },
    {
      timeoutMs: 1e4,
      attempts: 1
    }
  );
}
async function reconcileEvents(config, events) {
  const serializedEvents = JSON.stringify(events);
  const manifestHash = createHash3("sha256").update(serializedEvents, "utf8").digest("hex");
  const requestBody = JSON.stringify({
    manifest: {
      schemaVersion: 1,
      eventCount: events.length,
      verifyReadback: true,
      retainHistory: true,
      sha256: manifestHash,
      collectorVersion: VERSION,
      pricingVersion: PRICING_VERSION
    },
    ...Buffer.byteLength(serializedEvents) > 850 * 1024 ? { eventsGzip: gzipSync(serializedEvents).toString("base64") } : { events }
  });
  if (Buffer.byteLength(requestBody) > 900 * 1024) {
    throw new Error(
      "\u672C\u673A\u65E5\u8BB0\u5F55\u8D85\u8FC7\u5B89\u5168\u540C\u6B65\u4E0A\u9650\uFF0C\u8BF7\u5347\u7EA7\u91C7\u96C6\u5668\u540E\u91CD\u8BD5"
    );
  }
  const data = await fetchJson(
    RECONCILE_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.deviceToken}`,
        "Content-Type": "application/json"
      },
      body: requestBody
    },
    {
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
      attempts: 1
    }
  );
  if (data.accepted !== events.length || data.manifestHash !== manifestHash || data.verifiedTokens !== events.reduce((sum, e) => sum + e.totalTokens, 0)) {
    throw new Error("\u4E2A\u4EBA\u7528\u91CF\u56DE\u6267\u4E0E\u672C\u673A\u4E0D\u4E00\u81F4\uFF0C\u5DF2\u4FDD\u7559\u4E0A\u6B21\u8FDB\u5EA6");
  }
  console.log(
    `\u6743\u5A01\u6821\u6B63\u5B8C\u6210\uFF1A\u4FDD\u7559 ${numberValue(data.accepted)} \u6761\uFF0C\u6E05\u7406 ${numberValue(data.deleted)} \u6761\u65E7\u8BB0\u5F55\uFF0C\u91CD\u5EFA ${numberValue(data.affectedDates)} \u5929`
  );
  return data;
}
function antigravityUploadEvent(event2) {
  const price = estimateApiCost(event2);
  return {
    ...event2,
    pricingTier: price?.longContext ? "long_context" : "standard",
    estimatedCostMicros: price?.estimatedCostMicros || 0,
    currency: "USD",
    pricingVersion: price?.pricingVersion || "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION
  };
}
function antigravityCoverageStart(now, configuredSince, memberSince) {
  const retainedSince = now.getTime() - ANTIGRAVITY_RETENTION_DAYS * 864e5;
  const floor = memberSince ? Date.parse(memberSince) : retainedSince;
  return new Date(Math.max(floor, configuredSince ? Date.parse(configuredSince) : floor)).toISOString();
}
function antigravityStatus(state, now, scan, accepted = 0, coverageSince) {
  const counts2 = Object.fromEntries(ANTIGRAVITY_STATUS_COUNTS.filter((key) => Number.isSafeInteger(scan?.[key]) && scan[key] >= 0).map((key) => [key, scan[key]]));
  return {
    state,
    observedAt: now.toISOString(),
    ...counts2,
    accepted,
    ...coverageSince ? { coverageSince } : {}
  };
}
function addTodayAntigravityUsage(status2, now, records) {
  const todayDate = dateInShanghai(now.toISOString());
  const today = records.filter(({ startedAt }) => dateInShanghai(startedAt) === todayDate);
  const todayTokens = today.reduce((total, event2) => total + event2.totalTokens, 0);
  if (Number.isSafeInteger(todayTokens)) {
    Object.assign(status2, { todayDate, todayTokens, todayResponses: today.length });
  }
}
function printAntigravityStatus(status2, { warn = false } = {}) {
  const counts2 = ANTIGRAVITY_STATUS_COUNTS.filter((key) => Object.hasOwn(status2, key)).map((key) => `${key}=${status2[key]}`);
  console.log(`Antigravity status: ${[status2.state, ...counts2, `accepted=${status2.accepted}`].join(" ")}`);
  if (warn && Object.hasOwn(ANTIGRAVITY_INCOMPLETE_MESSAGES, status2.state)) {
    console.warn(ANTIGRAVITY_INCOMPLETE_MESSAGES[status2.state]);
  }
}
async function antigravityRequest(config, payload, url = ANTIGRAVITY_UPLOAD_URL) {
  return fetchJson(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + config.deviceToken, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }, { timeoutMs: url === HEARTBEAT_URL ? 1e4 : UPLOAD_REQUEST_TIMEOUT_MS, attempts: 1 });
}
async function verifyAntigravityLedger(config, records) {
  const missing = /* @__PURE__ */ new Set();
  const conflicts = /* @__PURE__ */ new Set();
  for (let i = 0; i < records.length; i += 500) {
    const verify2 = records.slice(i, i + 500).map((e) => ({
      eventId: e.eventId,
      digest: createHash3("sha256").update(JSON.stringify([
        e.startedAt,
        e.model,
        e.inputTokens,
        e.outputTokens,
        e.cacheReadTokens,
        e.cacheWriteTokens,
        e.reasoningTokens,
        e.totalTokens
      ])).digest("hex")
    }));
    const result = await antigravityRequest(config, { verify: verify2 });
    const ids = new Set(verify2.map((item) => item.eventId));
    if (result?.checked !== verify2.length || !Array.isArray(result.missing) || !Array.isArray(result.conflicts) || ![...result.missing, ...result.conflicts].every((id) => ids.delete(id))) {
      throw new Error("Invalid Antigravity ledger receipt.");
    }
    for (const id of result.missing) missing.add(id);
    for (const id of result.conflicts) conflicts.add(id);
  }
  return { missing, conflicts };
}
async function syncAntigravity(config) {
  const now = /* @__PURE__ */ new Date();
  if (config.antigravity !== true) {
    return { status: antigravityStatus("disabled", now), scannedAt: null, quotaInScope: false };
  }
  const combined = config.antigravityScope === "t3+cli";
  const verify2 = () => verifyCombinedLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash);
  const blocked = (accountCheck2) => ({
    status: { ...antigravityStatus("partial", now), ...accountCheck2 ? { accountCheck: accountCheck2 } : {} },
    scannedAt: null,
    quotaInScope: false
  });
  const guardPath = path4.join(DATA_DIR, "antigravity-account-guard.json");
  const hold = async (bindingId, reason) => {
    await replacePrivateJson(guardPath, { deviceId: config.deviceId, paused: true });
    return blocked({ bindingId, state: "mismatch", ...reason ? { reason } : {} });
  };
  const preflight = (reply) => antigravityRequest(config, {
    collectorVersion: VERSION,
    requestAccountCheck: true,
    accountMatchVersion: 1,
    ...reply ? { accountMatch: reply } : {}
  }, HEARTBEAT_URL).catch(() => null);
  let settings = await preflight();
  if (!asObject(settings)) return blocked();
  const offer = settings.accountMatch;
  if (offer != null) {
    if (settings.accountCheck || combined) return blocked();
    const result = await matchFamilyRoster(HOME_DIR, config.antigravityT3Profile, config.antigravityScope, offer);
    if (!result) return blocked();
    if (result.state === "outside") return hold(offer.id, "outside");
    if (!result.reply) return blocked({ bindingId: offer.id, state: "unavailable" });
    settings = await preflight(result.reply);
    if (settings?.matchConflict) return hold(offer.id, "conflict");
    if (settings?.accountCheck?.requireMatch !== true || settings.accountMatch) return blocked();
  }
  const binding = settings.accountCheck;
  if (binding != null && (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(binding.bindingId) || !/^[a-f0-9]{64}$/.test(binding.expectedDigest))) return blocked();
  const checkLogin = () => compareFamilyLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityScope, binding);
  const first = binding ? await checkLogin() : null;
  if (first === "mismatch") return hold(binding.bindingId);
  const unverified = () => blocked(binding ? { bindingId: binding.bindingId, state: "unavailable" } : null);
  if (binding?.requireMatch && first !== "matched") return unverified();
  if (combined && !await verify2().then(() => true, () => false)) return unverified();
  const useLedger = settings.ledgerVersion === 1;
  const memberSince = useLedger ? settings.ledgerSince : void 0;
  if (memberSince !== void 0 && (typeof memberSince !== "string" || !Number.isFinite(Date.parse(memberSince)) || Date.parse(memberSince) > now.getTime())) return blocked();
  let scan, coverageSince;
  try {
    coverageSince = antigravityCoverageStart(now, config.antigravitySince, memberSince);
    scan = await readAntigravityUsage({
      homeDir: HOME_DIR,
      now,
      since: coverageSince,
      t3Profile: config.antigravityT3Profile,
      scope: config.antigravityScope
    });
  } catch {
    return blocked();
  }
  if (combined && (!scan.complete || !await verify2().then(() => true, () => false))) return unverified();
  const last = binding ? await checkLogin() : null;
  if (last === "mismatch") return hold(binding.bindingId);
  if (binding?.requireMatch && last !== "matched") return unverified();
  const accountCheck = binding ? {
    bindingId: binding.bindingId,
    state: first === "matched" && last === "matched" ? "matched" : "unavailable"
  } : null;
  let guard;
  try {
    guard = JSON.parse(await readFile3(guardPath, "utf8"));
    if (typeof guard?.deviceId !== "string" || !guard.paused && !Number.isFinite(Date.parse(guard.since))) return blocked();
  } catch (error) {
    if (error.code !== "ENOENT") return blocked();
  }
  if (guard && guard.deviceId === config.deviceId) {
    if (guard.paused) {
      if (binding && accountCheck.state !== "matched") return blocked(accountCheck);
      coverageSince = now.toISOString();
      await replacePrivateJson(guardPath, { deviceId: config.deviceId, since: coverageSince });
    } else if (guard.since > coverageSince) coverageSince = guard.since;
  }
  const context = {
    scope: scan.scope,
    ...accountCheck ? { accountCheck } : {},
    ...memberSince ? { historySince: memberSince } : {}
  };
  let ledger;
  let state = scan.state;
  const profileResolved = state !== "profile_required";
  const coverageMeasured = profileResolved && scan.supportedFiles > 0;
  const quotaInScope = profileResolved && (!accountCheck || accountCheck.state === "matched") && (Boolean(config.antigravityT3Profile) || scan.scope === "default");
  const scopedRecords = profileResolved ? scan.events.filter(({ startedAt }) => startedAt >= coverageSince) : [];
  let accepted = 0;
  if (scopedRecords.length > 0 || state === "complete") {
    const stored = asObject(await readJson(ANTIGRAVITY_STATE_PATH, {})) || {};
    const samePairing = stored.deviceId === config.deviceId && stored.pairedAt === config.pairedAt;
    const before = samePairing ? asObject(stored.events) || {} : {};
    const observed = {};
    const confirmed = { ...before };
    let repaired = 0;
    let conflicts = 0;
    try {
      for (let offset = 0; offset < scopedRecords.length; offset += 500) {
        const page = scopedRecords.slice(offset, offset + 500);
        const audit = useLedger ? await verifyAntigravityLedger(config, page) : null;
        const changes = [];
        for (const record of page) {
          const event2 = antigravityUploadEvent(record);
          const digest2 = createHash3("sha256").update(JSON.stringify(event2)).digest("hex");
          observed[event2.eventId] = digest2;
          if (audit) {
            if (audit.conflicts.has(event2.eventId)) continue;
            if (!audit.missing.has(event2.eventId)) {
              confirmed[event2.eventId] = digest2;
              continue;
            }
          } else if (before[event2.eventId] === digest2) continue;
          changes.push(event2);
        }
        for (let index = 0; index < changes.length; index += ANTIGRAVITY_UPLOAD_BATCH_SIZE) {
          const events = changes.slice(index, index + ANTIGRAVITY_UPLOAD_BATCH_SIZE);
          const data = await antigravityRequest(config, { events, ...context });
          const totalTokens = events.reduce((sum, event2) => sum + event2.totalTokens, 0);
          if (data?.accepted !== events.length || Object.hasOwn(data, "uniqueResponses") && data.uniqueResponses !== events.length || Object.hasOwn(data, "totalTokens") && data.totalTokens !== totalTokens) {
            throw new Error("Antigravity batch receipt does not match the submitted calls.");
          }
          accepted += data.accepted;
          if (!audit) for (const event2 of events) confirmed[event2.eventId] = observed[event2.eventId];
        }
        if (audit) {
          const after = await verifyAntigravityLedger(config, changes);
          if (after.missing.size) throw new Error("Antigravity ledger readback incomplete.");
          conflicts += audit.conflicts.size + after.conflicts.size;
          for (const { eventId } of changes) {
            if (after.conflicts.has(eventId)) continue;
            if (before[eventId]) repaired++;
            confirmed[eventId] = observed[eventId];
          }
        }
      }
      if (useLedger) {
        if (conflicts) state = "partial";
        ledger = { since: coverageSince, checked: scopedRecords.length, repaired, conflicts };
      }
    } catch {
      state = "upload_failed";
    }
    const next = state === "complete" ? observed : confirmed;
    if (accepted || Object.keys(next).length !== Object.keys(before).length) {
      try {
        await replacePrivateJson(ANTIGRAVITY_STATE_PATH, {
          deviceId: config.deviceId,
          pairedAt: config.pairedAt,
          events: next
        });
      } catch {
        console.warn("Antigravity acknowledgment cache could not be saved. The next scheduled run will retry.");
      }
    }
  }
  const status2 = antigravityStatus(state, now, scan, accepted, coverageMeasured ? coverageSince : void 0);
  if (state !== "upload_failed" && (state === "complete" || scopedRecords.length > 0)) {
    addTodayAntigravityUsage(status2, now, scopedRecords);
  }
  if (ledger) status2.ledger = ledger;
  Object.assign(status2, context);
  if (combined) status2.sourceFiles = scan.sourceFiles;
  return {
    status: status2,
    scannedAt: state === "complete" ? status2.observedAt : null,
    quotaInScope,
    // Keep the challenge in memory only. Re-check after the separate quota probe.
    confirmQuota: binding && quotaInScope ? checkLogin : null
  };
}
async function runPairedUsage(args) {
  const config = await readJson(CONFIG_PATH, null);
  if (!config?.deviceToken) {
    throw new Error("\u8BBE\u5907\u5C1A\u672A\u914D\u5BF9\uFF0C\u8BF7\u5148\u767B\u5F55\u8BCD\u5143\u7528\u91CF\u5B98\u7F51\u751F\u6210\u914D\u5BF9\u7801");
  }
  const pinned = config.antigravityScope === "t3+cli" || Object.hasOwn(config, "antigravityAccountHash");
  if (pinned && (config.antigravityScope !== "t3+cli" || config.antigravityOnly !== true || config.antigravity !== true || !config.antigravityT3Profile || !config.antigravityAccountHash)) {
    throw new Error("Incomplete pinned account settings. Upload blocked.");
  }
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  let heartbeatAt = null;
  let heartbeatError = null;
  let agyStatus = { state: "error" }, antigravityScannedAt, antigravityQuota;
  try {
    const antigravity = await syncAntigravity(config);
    const { quotaInScope } = antigravity;
    agyStatus = antigravity.status;
    antigravityScannedAt = antigravity.scannedAt;
    printAntigravityStatus(agyStatus, { warn: true });
    antigravityQuota = quotaInScope ? await readAntigravityQuota(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash).catch(() => null) : null;
    if (antigravityQuota && antigravity.confirmQuota && await antigravity.confirmQuota() !== "matched") {
      antigravityQuota = null;
    }
    if (pinned && quotaInScope) {
      await verifyCombinedLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash);
      if (!antigravityQuota) throw new Error("Verified Google quota unavailable. Heartbeat blocked.");
    }
    try {
      const heartbeat = await sendHeartbeat(config, { antigravityStatus: agyStatus, antigravityScannedAt, antigravityQuota });
      heartbeatAt = heartbeat?.lastSeenAt || (/* @__PURE__ */ new Date()).toISOString();
    } catch (error) {
      heartbeatError = String(error && error.message ? error.message : error).slice(
        0,
        240
      );
      console.warn(`\u8BBE\u5907\u5FC3\u8DF3\u6682\u65F6\u5931\u8D25\uFF0C\u7EE7\u7EED\u68C0\u67E5\u7528\u91CF\uFF1A${heartbeatError}`);
    }
  } catch (error) {
    if (!config.personalSources) throw error;
    heartbeatError = "\u5BB6\u5EAD\u8D26\u53F7\u6216\u989D\u5EA6\u6821\u9A8C\u5931\u8D25\uFF0C\u672A\u66F4\u65B0\u5BB6\u5EAD\u5FC3\u8DF3";
    console.warn(heartbeatError);
  }
  let scan = null;
  let usageError = null;
  let accepted = 0;
  let deleted = 0;
  if (!config.antigravityOnly || config.personalSources === true) {
    try {
      const binding = createHash3("sha256").update(config.deviceToken).digest("hex");
      scan = await scanUsage({ personal: config.personalSources === true, binding });
      printPersonalCoverage(scan.coverage);
      if (scan.needsReconcile) {
        const result = await reconcileEvents(config, scan.events);
        accepted = numberValue(result.accepted);
        deleted = numberValue(result.deleted);
      }
      await replacePrivateJson(STATE_PATH, {
        binding,
        files: scan.nextFiles,
        sessions: scan.sessions,
        stateVersion: STATE_VERSION,
        pricingVersion: PRICING_VERSION,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      console.log(scan.needsReconcile ? `\u5E38\u89C4\u7528\u91CF\u5DF2\u540C\u6B65\uFF0C\u6821\u6B63 ${accepted} \u6761\u65E5\u8BB0\u5F55` : "\u5E38\u89C4\u7528\u91CF\u6CA1\u6709\u65B0\u589E\u6216\u53D8\u5316\u7684\u4F1A\u8BDD");
    } catch (error) {
      usageError = String(error?.message || error).slice(0, 240);
      console.warn(`\u5E38\u89C4\u7528\u91CF\u6682\u65F6\u65E0\u6CD5\u540C\u6B65\uFF0C\u4E0B\u6B21\u8FD0\u884C\u5C06\u91CD\u8BD5\uFF1A${usageError}`);
    }
  }
  const agyComplete = agyStatus.state === "disabled" || agyStatus.state === "complete";
  const ok = agyComplete && Boolean(heartbeatAt) && !usageError && !scan?.coverage?.failedSources.length;
  await replacePrivateJson(STATUS_PATH, {
    ok,
    startedAt,
    completedAt: (/* @__PURE__ */ new Date()).toISOString(),
    heartbeatAt,
    heartbeatOk: Boolean(heartbeatAt),
    heartbeatError,
    usageError,
    personal: scan?.coverage,
    scannedChanges: scan?.needsReconcile ? scan.events.length : 0,
    accepted,
    deleted,
    antigravity: { ...agyStatus, scannedAt: antigravityScannedAt },
    ...pinned ? { antigravityQuota } : {}
  });
  if (usageError) process.exitCode = 1;
  else if ((pinned || args.includes("--verify-install")) && !ok) process.exitCode = 2;
}
function printPersonalCoverage(coverage) {
  if (coverage?.failedSources?.length) console.warn("\u90E8\u5206\u4E2A\u4EBA\u6765\u6E90\u5F85\u8BFB\u53D6\uFF1A" + coverage.failedSources.join("\u3001"));
  if (coverage?.pendingArchives) {
    console.warn("Antigravity \u6709 " + coverage.pendingArchives + " \u4EFD\u65E7\u6863\u672A\u627E\u5230\u53EF\u9A8C\u8BC1\u7684\u8BA1\u91CF\u3002\u4FDD\u7559\u5DF2\u6709\u7EDF\u8BA1\uFF0C\u6BCF\u6B21\u540C\u6B65\u81EA\u52A8\u590D\u67E5\u3002");
  }
}
async function previewRegularUsage(personal = false) {
  const scan = await scanUsage({ ignoreState: true, personal });
  printPersonalCoverage(scan.coverage);
  const totals = /* @__PURE__ */ new Map();
  let totalTokens = 0;
  let cachedInputTokens = 0;
  let uncachedAndOutputTokens = 0;
  let estimatedCostMicros = 0;
  let unpricedRecords = 0;
  for (const event2 of scan.events) {
    totalTokens += event2.totalTokens;
    cachedInputTokens += event2.cacheReadTokens;
    uncachedAndOutputTokens += Math.max(
      0,
      event2.inputTokens - event2.cacheReadTokens - event2.cacheWriteTokens + event2.outputTokens
    );
    estimatedCostMicros += event2.estimatedCostMicros;
    if (event2.pricingVersion === "not_calculated") {
      unpricedRecords += 1;
    }
    totals.set(
      event2.source,
      (totals.get(event2.source) || 0) + event2.totalTokens
    );
  }
  console.log(
    `\u626B\u63CF ${scan.logFiles} \u4E2A\u65E5\u5FD7\u5206\u5377\uFF0C\u751F\u6210 ${scan.events.length} \u6761\u53BB\u91CD\u65E5\u8BB0\u5F55`
  );
  if (scan.codexCompressedFiles > 0) {
    console.log(`\u5176\u4E2D Codex \u538B\u7F29\u5206\u5377\uFF1A${scan.codexCompressedFiles}`);
  }
  console.log(`\u603B Token\uFF08\u65E5\u8BB0\u5F55\u7D2F\u8BA1\uFF09\uFF1A${totalTokens.toLocaleString("zh-CN")}`);
  console.log(`\u5176\u4E2D\u7F13\u5B58\u8F93\u5165\uFF1A${cachedInputTokens.toLocaleString("zh-CN")}`);
  console.log(
    `\u975E\u7F13\u5B58\u8F93\u5165\u4E0E\u8F93\u51FA\uFF1A${uncachedAndOutputTokens.toLocaleString("zh-CN")}`
  );
  for (const [source, tokens] of totals) {
    console.log(`${source}\uFF1A${tokens.toLocaleString("zh-CN")}`);
  }
  console.log(
    `\u9884\u4F30 API \u4EF7\u503C\uFF1A$${(estimatedCostMicros / 1e6).toFixed(2)}`
  );
  if (unpricedRecords > 0) {
    console.log(`\u672A\u5B9A\u4EF7\u65E5\u8BB0\u5F55\uFF1A${unpricedRecords}`);
  }
}
function printAntigravityScope(config) {
  console.log("\u4E2A\u4EBA\u591A\u5DE5\u5177\u91C7\u96C6\uFF1A" + (config?.personalSources ? "\u5DF2\u5F00\u542F" : "\u672A\u5F00\u542F"));
  const enabled = config?.antigravity === true;
  console.log(`Antigravity collection: ${enabled ? "enabled" : "disabled"}`);
  if (config?.antigravityOnly && !config.personalSources) console.log("Other usage sources: disabled");
  if (!enabled) return;
  const source = config.antigravityT3Profile ? "selected T3 instance" : config.antigravityScope === "default" ? "local desktop/CLI" : "local desktop/CLI or a single unambiguous T3 instance";
  console.log(`Antigravity source: ${source}`);
  console.log(`Antigravity upload window: family membership start, otherwise last ${ANTIGRAVITY_RETENTION_DAYS} days` + (config.antigravitySince ? `, at or after ${config.antigravitySince}` : ""));
}
async function preview(args) {
  if (args.includes("--personal")) return previewRegularUsage(true);
  const config = await readJson(CONFIG_PATH, {});
  const requested = await requestedAntigravityOptions(args);
  if (!config.antigravityOnly && !requested.only && !requested.t3Profile && !requested.scope) {
    await previewRegularUsage();
  }
  printAntigravityScope(config);
  const options = resolveAntigravityOptions(requested, config);
  if (options.antigravity) {
    const now = /* @__PURE__ */ new Date();
    const coverageSince = antigravityCoverageStart(now, options.antigravitySince);
    const local = await readAntigravityUsage({
      homeDir: HOME_DIR,
      now,
      t3Profile: options.antigravityT3Profile,
      scope: options.antigravityScope
    });
    const events = local.events.filter(({ startedAt }) => startedAt >= coverageSince);
    const tokens = events.reduce((sum, event2) => sum + event2.totalTokens, 0);
    console.log(`Antigravity preview since ${coverageSince}: ${events.length} calls, ${tokens.toLocaleString("en-US")} tokens`);
    printAntigravityStatus(antigravityStatus(local.state, now, local), { warn: true });
  }
  console.log("\u672C\u6B21\u4EC5\u672C\u5730\u9884\u89C8\uFF0C\u6CA1\u6709\u4E0A\u4F20\u6570\u636E\u3002");
}
async function localNodeExecutables() {
  const win = process.platform === "win32";
  const nodeName = win ? "node.exe" : "node";
  const fixed = win ? [
    process.env.NVM_SYMLINK,
    process.env.FNM_MULTISHELL_PATH,
    process.env.ProgramFiles && path4.join(process.env.ProgramFiles, "nodejs"),
    process.env["ProgramFiles(x86)"] && path4.join(process.env["ProgramFiles(x86)"], "nodejs"),
    process.env.LOCALAPPDATA && path4.join(process.env.LOCALAPPDATA, "Programs", "nodejs")
  ] : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/opt/local/bin", path4.join(HOME_DIR, ".local", "bin")];
  const versionManagers = win ? [[process.env.NVM_HOME, []]] : [
    [path4.join(process.env.NVM_DIR || path4.join(HOME_DIR, ".nvm"), "versions", "node"), ["bin"]],
    [path4.join(HOME_DIR, ".volta", "tools", "image", "node"), ["bin"]]
  ];
  for (const [root, suffix] of versionManagers) {
    if (!root) continue;
    const entries = await readdir3(root, { withFileTypes: true }).catch(() => []);
    const installed = entries.filter((entry) => entry.isDirectory() && /^v?\d/.test(entry.name));
    installed.sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }));
    fixed.push(...installed.map((entry) => path4.join(root, entry.name, ...suffix)));
  }
  const candidates = [
    process.execPath,
    ...(process.env.PATH || "").split(path4.delimiter).concat(fixed).filter((directory) => directory && path4.isAbsolute(directory)).map((directory) => path4.join(directory, nodeName))
  ];
  return [...new Set(candidates)].filter(existsSync);
}
function stableNodeExecutable(execPath = process.execPath, {
  platformName = process.platform,
  pathExists = existsSync,
  resolveRealPath = realpathSync2
} = {}) {
  if (platformName === "win32" || !execPath) return execPath;
  let realExec;
  try {
    realExec = resolveRealPath(execPath);
  } catch {
    return execPath;
  }
  const match = /^(\/opt\/homebrew|\/usr\/local|\/home\/linuxbrew\/\.linuxbrew)\/Cellar\/(node(?:@[^/]+)?)\/[^/]+\/bin\/node$/.exec(
    realExec
  );
  if (!match) return execPath;
  const [, prefix, formula] = match;
  const candidates = [
    ...formula === "node" ? [path4.join(prefix, "bin", "node")] : [],
    path4.join(prefix, "opt", formula, "bin", "node")
  ];
  for (const candidate of candidates) {
    try {
      if (pathExists(candidate) && resolveRealPath(candidate) === realExec) {
        return candidate;
      }
    } catch {
    }
  }
  return execPath;
}
async function resolveInstallerRuntime(args) {
  const config = await readJson(CONFIG_PATH, {});
  if (args.includes("--personal") || config.personalSources || !args.includes("--no-antigravity") && (config.antigravity === true || args.includes("--antigravity"))) {
    for (const executable of await localNodeExecutables()) {
      const probe = spawnSync2(executable, [process.argv[1], "probe-native-sqlite"], {
        encoding: "utf8",
        timeout: 5e3,
        windowsHide: true
      });
      const resolved = probe.stdout?.trim();
      if (probe.status === 0 && resolved && path4.isAbsolute(resolved)) {
        console.log(resolved);
        return;
      }
    }
  }
  console.log(stableNodeExecutable());
}
async function probeNativeSqlite() {
  const runtime = await antigravitySqliteRuntime({ nativeOnly: true });
  if (runtime.mode === "node:sqlite") console.log(stableNodeExecutable());
  else process.exitCode = 1;
}
function xmlEscape(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
function systemdQuote(value) {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("%", "%%")}"`;
}
function shellQuote(value) {
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}
function windowsBatchValue(value) {
  return value.replaceAll("%", "%%");
}
function windowsHiddenLauncherScript() {
  return [
    'var fso = new ActiveXObject("Scripting.FileSystemObject");',
    'var shell = new ActiveXObject("WScript.Shell");',
    "shell.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName);",
    String.raw`var exitCode = shell.Run('cmd.exe /d /v:off /c ".\\run.cmd"', 0, true);`,
    "WScript.Quit(exitCode);",
    ""
  ].join("\r\n");
}
function windowsTaskCommand(launcherPath) {
  return `wscript.exe //B //NoLogo //E:JScript "${launcherPath}"`;
}
async function installManagementCommand() {
  const collectorPath = path4.resolve(process.argv[1]);
  if (process.platform === "win32") {
    const directory = path4.join(DATA_DIR, "app");
    await mkdir(directory, { recursive: true });
    const command2 = path4.join(directory, "token-usage.cmd");
    const relative = path4.relative(directory, collectorPath);
    const target = (path4.isAbsolute(relative) ? "" : "%~dp0") + windowsBatchValue(relative);
    const shim = [
      "@echo off",
      "setlocal DisableDelayedExpansion",
      "chcp 65001 >nul",
      'set /p "_TOKEN_USAGE_NODE="<"%~dp0node-path"',
      `"%_TOKEN_USAGE_NODE%" "${target}" %*`,
      "exit /b %errorlevel%",
      ""
    ].join("\r\n");
    await writeFile2(path4.join(directory, "node-path"), `${process.execPath}\r
`, "utf8");
    await writeFile2(command2, shim, "utf8");
    return command2;
  }
  const command = path4.join(HOME_DIR, ".local", "bin", "token-usage");
  await mkdir(path4.dirname(command), { recursive: true });
  await writeFile2(command, `#!/bin/sh
exec ${shellQuote(stableNodeExecutable())} ${shellQuote(collectorPath)} "$@"
`, { mode: 493 });
  await chmod(command, 493);
  return command;
}
function servicePaths() {
  if (process.platform === "darwin") {
    return {
      definition: path4.join(
        HOME_DIR,
        "Library",
        "LaunchAgents",
        "com.selfroam.token-usage.plist"
      ),
      label: "com.selfroam.token-usage"
    };
  }
  if (process.platform === "linux") {
    const unitDir = path4.join(HOME_DIR, ".config", "systemd", "user");
    return {
      definition: path4.join(unitDir, "token-usage.service"),
      timer: path4.join(unitDir, "token-usage.timer"),
      label: "token-usage.timer"
    };
  }
  return {
    definition: path4.join(DATA_DIR, "run.cmd"),
    launcher: path4.join(DATA_DIR, "run-hidden.js"),
    label: "TokenUsageCollector"
  };
}
async function installService() {
  const collectorPath = path4.resolve(process.argv[1]);
  const nodePath = stableNodeExecutable();
  const paths = servicePaths();
  const config = await readJson(CONFIG_PATH, {});
  const sqlite = config.antigravity === true ? await antigravitySqliteRuntime() : null;
  const sqlitePath = sqlite?.mode === "sqlite3" ? sqlite.executable : null;
  const serviceEnvironment = Object.entries({
    ...sqlitePath ? { TOKEN_USAGE_SQLITE_PATH: sqlitePath } : {},
    ...process.env.TOKEN_USAGE_HOME ? { TOKEN_USAGE_HOME: HOME_DIR } : {},
    ...process.env.TOKEN_USAGE_DATA_DIR ? { TOKEN_USAGE_DATA_DIR: DATA_DIR } : {}
  });
  await mkdir(path4.dirname(paths.definition), { recursive: true });
  if (process.platform === "darwin") {
    const environment = serviceEnvironment.length ? `<key>EnvironmentVariables</key>
  <dict>${serviceEnvironment.map(([name, value]) => `<key>${name}</key><string>${xmlEscape(value)}</string>`).join("")}</dict>` : "";
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${paths.label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(nodePath)}</string>
    <string>${xmlEscape(collectorPath)}</string>
    <string>run</string>
    <string>--once</string>
  </array>
  ${environment}
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>${xmlEscape(LOG_PATH)}</string>
  <key>StandardErrorPath</key><string>${xmlEscape(LOG_PATH)}</string>
</dict>
</plist>
`;
    await writeFile2(paths.definition, plist, "utf8");
    spawnSync2("launchctl", ["bootout", `gui/${process.getuid()}`, paths.definition]);
    execFileSync2("launchctl", [
      "bootstrap",
      `gui/${process.getuid()}`,
      paths.definition
    ]);
  } else if (process.platform === "linux") {
    const environment = serviceEnvironment.map(([name, value]) => `Environment=${systemdQuote(`${name}=${value}`)}
`).join("");
    const service = `[Unit]
Description=Token Usage Collector

[Service]
Type=oneshot
${environment}ExecStart=${systemdQuote(nodePath)} ${systemdQuote(collectorPath)} run --once
`;
    const timer = `[Unit]
Description=Run Token Usage Collector every 1 hour

[Timer]
OnBootSec=2min
OnUnitActiveSec=1h
Persistent=true

[Install]
WantedBy=timers.target
`;
    await writeFile2(paths.definition, service, "utf8");
    await writeFile2(paths.timer, timer, "utf8");
    execFileSync2("systemctl", ["--user", "daemon-reload"]);
    execFileSync2("systemctl", ["--user", "enable", "token-usage.timer"]);
    execFileSync2("systemctl", ["--user", "restart", "token-usage.timer"]);
  } else if (process.platform === "win32") {
    const wrapper = [
      "@echo off",
      "setlocal DisableDelayedExpansion",
      "chcp 65001 >nul",
      ...serviceEnvironment.map(([name, value]) => `set "${name}=${windowsBatchValue(value)}"`),
      `"${windowsBatchValue(nodePath)}" "${windowsBatchValue(collectorPath)}" run --once >> "${windowsBatchValue(LOG_PATH)}" 2>&1`,
      "exit /b %errorlevel%",
      ""
    ].join("\r\n");
    await writeFile2(paths.definition, wrapper, "utf8");
    await writeFile2(paths.launcher, windowsHiddenLauncherScript(), "ascii");
    const taskCommand = windowsTaskCommand(paths.launcher);
    execFileSync2("schtasks", [
      "/Create",
      "/F",
      "/SC",
      "HOURLY",
      "/MO",
      "1",
      "/TN",
      paths.label,
      "/TR",
      taskCommand
    ]);
  } else {
    throw new Error(`\u6682\u4E0D\u652F\u6301 ${process.platform}`);
  }
  if (!serviceStatus()) throw new Error("Collector background task could not be verified.");
  console.log("Background task installed. The collector runs every 1 hour.");
}
async function finishInstall(repairArgs) {
  if (repairArgs) await enableAntigravity(repairArgs);
  const command = await installManagementCommand();
  try {
    await withRunLock(() => runPairedUsage(["--verify-install"]), { wait: true });
  } catch (error) {
    console.error(`Immediate sync failed: ${error.message}`);
    process.exitCode = 1;
  }
  try {
    await installService();
  } catch (error) {
    console.error(`Background task setup failed: ${error.message}`);
    process.exitCode = 1;
  }
  await status();
  console.log(`Management command: ${process.platform === "win32" ? "& " : ""}"${command}" status`);
}
async function uninstallService() {
  const paths = servicePaths();
  if (process.platform === "darwin") {
    spawnSync2("launchctl", [
      "bootout",
      `gui/${process.getuid()}`,
      paths.definition
    ]);
    await rm2(paths.definition, { force: true });
  } else if (process.platform === "linux") {
    spawnSync2("systemctl", [
      "--user",
      "disable",
      "--now",
      "token-usage.timer"
    ]);
    await rm2(paths.definition, { force: true });
    await rm2(paths.timer, { force: true });
    spawnSync2("systemctl", ["--user", "daemon-reload"]);
  } else if (process.platform === "win32") {
    spawnSync2("schtasks", ["/Delete", "/F", "/TN", paths.label]);
    await rm2(paths.definition, { force: true });
    await rm2(paths.launcher, { force: true });
  }
  console.log("\u540E\u53F0\u4EFB\u52A1\u5DF2\u5378\u8F7D\uFF0C\u672C\u5730\u7EDF\u8BA1\u6570\u636E\u548C\u8BBE\u5907\u914D\u5BF9\u4FE1\u606F\u4ECD\u4FDD\u7559");
}
function serviceStatus() {
  const paths = servicePaths();
  if (process.platform === "darwin") {
    return spawnSync2("launchctl", ["print", `gui/${process.getuid()}/${paths.label}`]).status === 0;
  }
  if (process.platform === "linux") {
    return ["is-enabled", "is-active"].every((check) => spawnSync2("systemctl", ["--user", check, paths.label]).status === 0);
  }
  if (process.platform === "win32") {
    return spawnSync2("schtasks", ["/Query", "/TN", paths.label]).status === 0;
  }
  return false;
}
async function status() {
  const config = await readJson(CONFIG_PATH, null);
  const last = await readJson(STATUS_PATH, null);
  console.log(`\u91C7\u96C6\u5668\u7248\u672C\uFF1A${VERSION}`);
  console.log(`\u8BBE\u5907\u914D\u5BF9\uFF1A${config?.deviceToken ? "\u5DF2\u914D\u5BF9" : "\u672A\u914D\u5BF9"}`);
  console.log(`\u540E\u53F0\u4EFB\u52A1\uFF1A${serviceStatus() ? "\u5DF2\u5B89\u88C5" : "\u672A\u5B89\u88C5"}`);
  console.log(`\u6700\u8FD1\u540C\u6B65\uFF1A${last?.completedAt || "\u5C1A\u672A\u540C\u6B65"}`);
  if (config?.personalSources) printPersonalCoverage(last?.personal);
  printAntigravityScope(config);
  if (config?.antigravity === true) {
    if (last?.antigravity?.state) printAntigravityStatus(last.antigravity);
    console.log(`${ANTIGRAVITY_SOURCE} \u6700\u8FD1\u5B8C\u6574\u626B\u63CF\uFF1A${last?.antigravity?.scannedAt || "\u5F53\u524D\u65E0\u53EF\u7528\u7ED3\u679C"}`);
  }
  console.log(`\u6570\u636E\u76EE\u5F55\uFF1A${DATA_DIR}`);
}
async function doctor() {
  const codexRoots = ["sessions", "archived_sessions"].map((name) => path4.join(HOME_DIR, ".codex", name));
  const claudePath = path4.join(HOME_DIR, ".claude", "projects");
  const hermesPath = path4.join(HOME_DIR, ".hermes", "logs");
  console.log(`Node.js\uFF1A${process.version}`);
  console.log(`\u7CFB\u7EDF\uFF1A${platform()}-${arch()}`);
  console.log(`Codex \u65E5\u5FD7\uFF1A${codexRoots.some(existsSync) ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}`);
  console.log(`Codex .jsonl.zst\uFF1A${typeof zlib3.createZstdDecompress === "function" ? "\u652F\u6301" : "\u8BF7\u5347\u7EA7 Node.js"}`);
  console.log(`Claude Code \u65E5\u5FD7\uFF1A${existsSync(claudePath) ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}`);
  console.log(`Hermes \u65E5\u5FD7\uFF1A${existsSync(hermesPath) ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}`);
  const config = await readJson(CONFIG_PATH, {});
  const inspection = await antigravityDoctor(HOME_DIR, config.antigravityT3Profile, { scope: config.antigravityScope });
  if (config.antigravityT3Profile) {
    console.log(`Antigravity \u5BF9\u8BDD\u76EE\u5F55\uFF1AT3 \u5B9E\u4F8B${inspection.roots.t3 ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}`);
  } else {
    console.log(`Antigravity \u5BF9\u8BDD\u76EE\u5F55\uFF1A\u684C\u9762\u7AEF${inspection.roots.desktop ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}\uFF0CCLI ${inspection.roots.cli ? "\u5DF2\u53D1\u73B0" : "\u672A\u53D1\u73B0"}`);
  }
  console.log(`Antigravity SQLite: ${inspection.sqlite || "unavailable"}`);
  console.log(`Antigravity \u989D\u5EA6\u547D\u4EE4\uFF1A${inspection.agy ? "\u5DF2\u53D1\u73B0 agy\uFF08\u9700\u652F\u6301 usage --json \u5E76\u5DF2\u767B\u5F55\uFF09" : "\u672A\u53D1\u73B0 agy"}`);
  printAntigravityStatus(antigravityStatus(inspection.state, /* @__PURE__ */ new Date(), inspection), { warn: true });
  await status();
}
function privacy() {
  console.log("\u8BCD\u5143\u7528\u91CF\u91C7\u96C6\u5668\u9690\u79C1\u8FB9\u754C");
  console.log("- \u9ED8\u8BA4\u81EA\u52A8\u68C0\u67E5\u5B98\u7F51\u7B7E\u540D\u66F4\u65B0\uFF0C\u4EC5\u4E0B\u8F7D\u66F4\u65B0\u6E05\u5355\u4E0E\u91C7\u96C6\u5668\uFF0C\u4E0D\u53D1\u9001\u914D\u5BF9\u6216\u7528\u91CF\u4FE1\u606F\u3002\u53EF\u7528 auto-update off \u5173\u95ED\u3002");
  console.log("- \u4E0A\u4F20\uFF1AToken \u6570\u91CF\u3001\u5DE5\u5177\u3001\u6A21\u578B\u3001\u65F6\u95F4\u3001\u968F\u673A\u8BBE\u5907\u6807\u8BC6\u548C\u540C\u6B65\u72B6\u6001");
  console.log("- \u4EC5\u5728\u542F\u7528 personal \u540E\u8BFB\u53D6\u672C\u673A\u5404\u5DE5\u5177\u548C\u6240\u6709\u672C\u5730 Antigravity \u914D\u7F6E\u7684\u5386\u53F2\u7528\u91CF\uFF0C\u6309\u65E5\u6C47\u603B\u5230\u4E2A\u4EBA\u7EDF\u8BA1\u3002");
  console.log("- \u5BB6\u5EAD Antigravity \u4ECE\u83B7\u51C6\u7EDF\u8BA1\u7684\u8D77\u70B9\u81EA\u52A8\u6838\u9A8C\u5386\u53F2\uFF0C\u8865\u4F20\u7F3A\u5931\u7528\u91CF\u3001\u54C8\u5E0C\u8C03\u7528\u6807\u8BC6\u548C\u53EF\u7528\u989D\u5EA6\u7A97\u53E3");
  console.log("- \u672C\u4EBA\u540C\u610F\u81EA\u52A8\u5339\u914D\u540E\uFF0C\u8BBE\u5907\u4EC5\u5728\u672C\u673A\u6BD4\u5BF9\u5BB6\u5EAD\u540D\u5355\u3002\u4EC5\u5339\u914D\u65F6\u53D1\u9001\u672C\u6B21\u6838\u5BF9\u6458\u8981\uFF0C\u7EC4\u5185\u53EF\u89C1\u786E\u8BA4\u7684\u90AE\u7BB1\u3002");
  console.log("- \u4E0D\u4E0A\u4F20\uFF1A\u63D0\u793A\u8BCD\u3001\u56DE\u590D\u3001\u4EE3\u7801\u3001\u6587\u4EF6\u6B63\u6587\u3001\u9879\u76EE\u540D\u548C\u672C\u673A\u6587\u4EF6\u8DEF\u5F84");
  console.log("- \u4E0D\u4E0A\u4F20\uFF1AAPI Key\u3001Cookie\u3001\u5BC6\u7801\u3001OAuth Token \u548C\u8D26\u53F7\u989D\u5EA6\u51ED\u8BC1");
  console.log(`- \u672C\u5730\u914D\u7F6E\uFF1A${DATA_DIR}`);
}
function help() {
  console.log(`\u8BCD\u5143\u7528\u91CF\u91C7\u96C6\u5668 ${VERSION}

\u7528\u6CD5\uFF1A
  token-usage pair --code ABCD-EFGH [--personal] [--antigravity | --antigravity-only | --no-antigravity] [--antigravity-since <ISO\u65F6\u95F4>]
  token-usage pair --code ABCD-EFGH --antigravity-t3-profile <\u5B9E\u4F8B\u76EE\u5F55\u540D|default> [--antigravity-since <ISO\u65F6\u95F4>]
  token-usage repair-antigravity [--antigravity-t3-profile <\u5B9E\u4F8B\u76EE\u5F55\u540D|default>] [--antigravity-since <ISO\u65F6\u95F4>]
  token-usage antigravity-profiles
  token-usage run --once
  token-usage personal status|on|off
  token-usage preview --personal
  token-usage auto-update status|on|off
  token-usage preview [--antigravity | --antigravity-t3-profile <\u5B9E\u4F8B\u76EE\u5F55\u540D|default>]
  token-usage status
  token-usage doctor
  token-usage privacy
  token-usage data
  token-usage service install|status|uninstall
`);
}
async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  if (command === "--version") {
    console.log(VERSION);
  } else if (command === "personal") {
    const [action = "status"] = args;
    if (!["on", "off", "status"].includes(action)) throw new Error("personal status|on|off");
    await withRunLock(async () => {
      const config = await readJson(CONFIG_PATH, {});
      if (!isPaired(config)) throw new Error("\u8BF7\u5148\u914D\u5BF9\u8BBE\u5907");
      if (action !== "status" && Boolean(config.personalSources) !== (action === "on")) {
        await replacePrivateJson(CONFIG_PATH + ".before-personal", config);
        config.personalSources = action === "on";
        await replacePrivateJson(CONFIG_PATH, config);
      }
      console.log("\u4E2A\u4EBA\u591A\u5DE5\u5177\u91C7\u96C6" + (config.personalSources ? "\u5DF2\u5F00\u542F" : "\u5DF2\u5173\u95ED") + "\uFF0C\u5BB6\u5EAD\u540C\u6B65\u8303\u56F4\u4E0D\u53D8");
    }, { wait: true });
  } else if (command === "auto-update") {
    const [action = "status"] = args;
    if (!["on", "off", "status"].includes(action)) throw new Error("auto-update status|on|off");
    if (action !== "status") await withRunLock(() => setUpdateEnabled(DATA_DIR, action === "on"), { wait: true });
    console.log(await updateEnabled(DATA_DIR) ? "\u81EA\u52A8\u5347\u7EA7\u5DF2\u5F00\u542F" : "\u81EA\u52A8\u5347\u7EA7\u5DF2\u5173\u95ED");
  } else if (command === "pair" || command === "connect") {
    await withRunLock(() => pair(args), { wait: true });
  } else if (command === "repair-antigravity") {
    await enableAntigravity([...args, "--check"]);
    if (!args.includes("--check")) await finishInstall(await chooseRepairSource(args));
  } else if (command === "antigravity-profiles") {
    const profiles = await listAntigravityT3Profiles(HOME_DIR);
    if (profiles.length) console.log(profiles.join("\n"));
    else console.log("No local Antigravity T3 instances with readable usage files found.");
  } else if (command === "run" || command === "upload") {
    await withRunLock(async () => {
      try {
        await runPairedUsage(args);
      } finally {
        if (command === "run" && args.length === 1 && args[0] === "--once" && existsSync(CONFIG_PATH)) {
          try {
            const result = await checkForUpdate(DATA_DIR, process.argv[1], VERSION);
            if (result === "installed") console.log("\u5DF2\u9A8C\u8BC1\u5E76\u5B89\u88C5\u65B0\u7248\u91C7\u96C6\u5668\uFF0C\u4E0B\u6B21\u540C\u6B65\u751F\u6548\u3002");
          } catch {
            console.warn("\u81EA\u52A8\u5347\u7EA7\u672A\u5B8C\u6210\uFF0C\u4FDD\u7559\u539F\u7248\uFF0C\u4E0B\u6B21\u540C\u6B65\u91CD\u8BD5\u3002");
          }
        }
      }
    }, { wait: args.includes("--verify-install") });
  } else if (command === "preview") {
    await preview(args);
  } else if (command === "status") {
    await status();
  } else if (command === "doctor") {
    await doctor();
  } else if (command === "privacy") {
    privacy();
  } else if (command === "data") {
    console.log(DATA_DIR);
  } else if (command === "service") {
    if (args[0] === "install") await installService();
    else if (args[0] === "uninstall") await uninstallService();
    else await status();
  } else if (command === "finish-install") {
    await finishInstall();
  } else if (command === "resolve-runtime") {
    await resolveInstallerRuntime(args);
  } else if (command === "probe-native-sqlite") {
    await probeNativeSqlite();
  } else {
    help();
  }
}
var invokedPath = process.argv[1] ? pathToFileURL(path4.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch(async (error) => {
    const message = error instanceof Error ? error.message : String(error);
    if (process.argv[2] === "run" || process.argv[2] === "upload") {
      await replacePrivateJson(STATUS_PATH, { ok: false, failedAt: (/* @__PURE__ */ new Date()).toISOString(), message }).catch(() => {
      });
    }
    console.error(`\u9519\u8BEF\uFF1A${message}`);
    process.exitCode = 1;
  });
}
export {
  PRICING_VERSION,
  buildDailyUsageEvents,
  buildHermesUsageEvents,
  estimateApiCost,
  mergeUsageSnapshots,
  parseClaudeFile,
  parseCodexFile,
  parseHermesLogFile,
  parseHermesLogLine,
  personalDailyUsage,
  readProjectedJsonLines,
  stableNodeExecutable,
  windowsHiddenLauncherScript,
  windowsTaskCommand
};
