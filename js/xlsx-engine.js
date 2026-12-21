/* ==========================================================================
   xlsx-engine.js — Pure-JS Zero-Dependency RTL .xlsx & .csv Reader / Writer
   Works 100% offline in all modern browsers (uses DecompressionStream).
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8');

  // --- CRC-32 table ---
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function xmlEsc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  }

  function colIndexToLetter(idx) {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function colLetterToIndex(letters) {
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  }

  // --- Pure-JS STORE ZIP Builder ---
  function buildZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 + nameLen)
      const lh = new ArrayBuffer(30);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
      lv.setUint16(8, 0, true);          // compression: STORE
      lv.setUint16(10, 0, true);         // mod time
      lv.setUint16(12, 0x5421, true);    // mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localParts.push(new Uint8Array(lh), nameBytes, dataBytes);

      // Central directory header (46 + nameLen)
      const ch = new ArrayBuffer(46);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);

      centralParts.push(new Uint8Array(ch), nameBytes);
      offset += 30 + nameBytes.length + size;
    }

    const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  /**
   * Generate a styled, RTL Arabic .xlsx Blob from headers and rows
   * @param {Object} opts
   * @param {string} opts.sheetName
   * @param {string[]} opts.headers
   * @param {Array<Array<string|number|null|undefined>>} opts.rows
   * @param {boolean} [opts.rtl=true]
   * @param {number[]} [opts.colWidths]
   */
  function generateXlsxBlob({ sheetName = 'البيانات', headers = [], rows = [], rtl = true, colWidths = null }) {
    const safeSheet = String(sheetName).replace(/[\\/*?:\[\]]/g, '').slice(0, 31) || 'Sheet1';
    const numCols = Math.max(headers.length, ...rows.map((r) => r.length), 1);

    // Calculate column widths automatically
    const widths = [];
    for (let c = 0; c < numCols; c++) {
      if (colWidths && colWidths[c]) {
        widths.push(colWidths[c]);
        continue;
      }
      let maxLen = String(headers[c] || '').length;
      for (let r = 0; r < rows.length; r++) {
        const val = rows[r][c];
        const l = val === null || val === undefined ? 0 : String(val).length;
        if (l > maxLen) maxLen = l;
      }
      widths.push(Math.min(44, Math.max(12, maxLen + 4)));
    }

    const colsXml = widths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('');

    const allRows = [headers, ...rows];
    const sheetRowsXml = allRows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const isHeader = rIdx === 0;
        const ht = isHeader ? ' ht="26" customHeight="1"' : ' ht="21" customHeight="1"';
        const cells = row
          .map((val, cIdx) => {
            const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
            const styleId = isHeader ? 1 : (rIdx % 2 === 0 ? 2 : 3);
            if (val === null || val === undefined || val === '') {
              return `<c r="${ref}" s="${styleId}"/>`;
            }
            if (!isHeader && typeof val === 'number' && Number.isFinite(val)) {
              return `<c r="${ref}" s="${styleId}" t="n"><v>${val}</v></c>`;
            }
            return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rowNum}"${ht}>${cells}</row>`;
      })
      .join('');

    const lastCol = colIndexToLetter(numCols - 1);
    const dimRef = `A1:${lastCol}${allRows.length}`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEsc(safeSheet)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    // Styles: 0 default, 1 header (teal + white bold), 2 even row (tinted), 3 odd row (white)
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="${dimRef}"/>
  <sheetViews>
    <sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}>
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${sheetRowsXml}</sheetData>
  <autoFilter ref="${dimRef}"/>
</worksheet>`;

    return buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: styles },
      { name: 'xl/worksheets/sheet1.xml', data: sheet },
    ]);
  }

  // --- CSV Parser / Writer ---
  function generateCsvBlob({ headers = [], rows = [] }) {
    const csvCell = (val) => {
      const s = val === null || val === undefined ? '' : String(val);
      if (/[",\r\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [headers, ...rows].map((r) => r.map(csvCell).join(','));
    // UTF-8 BOM so Excel opens Arabic characters properly
    return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  }

  function parseCsvText(text) {
    const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const firstLine = clean.split('\n').find((l) => l.trim().length > 0) || '';
    const counts = {
      ',': (firstLine.match(/,/g) || []).length,
      ';': (firstLine.match(/;/g) || []).length,
      '\t': (firstLine.match(/\t/g) || []).length,
    };
    let delim = ',';
    if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) delim = ';';
    else if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) delim = '\t';

    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delim) {
          row.push(cur.trim());
          cur = '';
        } else if (ch === '\n') {
          row.push(cur.trim());
          if (row.some((cell) => cell !== '')) rows.push(row);
          row = [];
          cur = '';
        } else {
          cur += ch;
        }
      }
    }
    row.push(cur.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
    return rows;
  }

  // --- Pure-JS ZIP Reader (supports STORE + DEFLATE via DecompressionStream) ---
  async function unzipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);

    // Find EOCD signature (0x06054b50) from the end
    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error('الملف ليس بصيغة Excel (.xlsx) صالحة.');

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const entries = new Map();
    let ptr = cdOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOffset = view.getUint32(ptr + 42, true);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.set(name, { method, compSize, localOffset });
      ptr += 46 + nameLen + extraLen + commentLen;
    }

    async function readText(path) {
      const entry = entries.get(path);
      if (!entry) return null;
      const lo = entry.localOffset;
      const lhNameLen = view.getUint16(lo + 26, true);
      const lhExtraLen = view.getUint16(lo + 28, true);
      const dataStart = lo + 30 + lhNameLen + lhExtraLen;
      const compData = bytes.subarray(dataStart, dataStart + entry.compSize);

      if (entry.method === 0) {
        return decoder.decode(compData);
      }
      if (entry.method === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('متصفحك لا يدعم فك ضغط ملفات .xlsx مباشرة. جرّب تحديث المتصفح أو حفظ الملف بصيغة .csv.');
        }
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compData);
        writer.close();
        const resp = new Response(ds.readable);
        const buf = await resp.arrayBuffer();
        return decoder.decode(buf);
      }
      throw new Error('طريقة ضغط غير مدعومة داخل ملف .xlsx.');
    }

    return { entries, readText };
  }

  async function parseXlsxBuffer(arrayBuffer) {
    const zip = await unzipEntries(arrayBuffer);
    const parser = new DOMParser();

    // Shared Strings
    const sharedStrings = [];
    const ssXml = await zip.readText('xl/sharedStrings.xml');
    if (ssXml) {
      const ssDoc = parser.parseFromString(ssXml, 'application/xml');
      const siNodes = ssDoc.getElementsByTagName('si');
      for (let i = 0; i < siNodes.length; i++) {
        const tNodes = siNodes[i].getElementsByTagName('t');
        let text = '';
        for (let j = 0; j < tNodes.length; j++) {
          text += tNodes[j].textContent || '';
        }
        sharedStrings.push(text);
      }
    }

    // Locate first worksheet path
    let sheetPath = 'xl/worksheets/sheet1.xml';
    if (!zip.entries.has(sheetPath)) {
      for (const k of zip.entries.keys()) {
        if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(k)) {
          sheetPath = k;
          break;
        }
      }
    }
    const sheetXml = await zip.readText(sheetPath);
    if (!sheetXml) throw new Error('لم يتم العثور على ورقة بيانات داخل ملف Excel.');

    const doc = parser.parseFromString(sheetXml, 'application/xml');
    const rowNodes = doc.getElementsByTagName('row');
    const matrix = [];

    for (let i = 0; i < rowNodes.length; i++) {
      const rowNode = rowNodes[i];
      const cells = rowNode.getElementsByTagName('c');
      const rowArr = [];
      let fallbackCol = 0;

      for (let j = 0; j < cells.length; j++) {
        const c = cells[j];
        const ref = c.getAttribute('r') || '';
        const colMatch = ref.match(/^([A-Z]+)/i);
        const colIdx = colMatch ? colLetterToIndex(colMatch[1].toUpperCase()) : fallbackCol;
        fallbackCol = colIdx + 1;

        const type = c.getAttribute('t') || '';
        let val = '';

        if (type === 's') {
          const v = c.getElementsByTagName('v')[0];
          const idx = v ? parseInt(v.textContent, 10) : -1;
          val = sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else if (type === 'inlineStr') {
          const tNodes = c.getElementsByTagName('t');
          let txt = '';
          for (let k = 0; k < tNodes.length; k++) txt += tNodes[k].textContent || '';
          val = txt;
        } else if (type === 'str') {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent || '' : '';
        } else if (type === 'b') {
          const v = c.getElementsByTagName('v')[0];
          val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent || '' : '';
        }

        while (rowArr.length < colIdx) rowArr.push('');
        rowArr[colIdx] = String(val).trim();
      }
      if (rowArr.some((x) => x !== '')) matrix.push(rowArr);
    }

    return matrix;
  }

  /**
   * Read an uploaded .xlsx or .csv File into a 2D array of strings
   */
  async function parseSpreadsheetFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'csv' || ext === 'txt') {
      const text = await file.text();
      return parseCsvText(text);
    }
    if (ext === 'xlsx') {
      const buf = await file.arrayBuffer();
      return await parseXlsxBuffer(buf);
    }
    if (ext === 'xls') {
      throw new Error('صيغة .xls القديمة غير مدعومة بدون خادم. يرجى حفظ الملف بصيغة .xlsx أو .csv من Excel ثم إعادة المحاولة.');
    }
    throw new Error('يرجى اختيار ملف بصيغة .xlsx أو .csv فقط.');
  }

  /**
   * Auto-detect column mapping from header row
   */
  function detectColumns(headers) {
    const mapping = { name: -1, className: -1, dob: -1 };
    headers.forEach((h, i) => {
      const n = STP.normalizeText(h);
      if (mapping.name === -1 && /(اسم|الطالب|الطالبه|name|student)/.test(n) && !/(صف|شعبه|فصل|class)/.test(n)) {
        mapping.name = i;
      } else if (mapping.className === -1 && /(صف|شعبه|فصل|القسم|class|section|grade|room)/.test(n)) {
        mapping.className = i;
      } else if (mapping.dob === -1 && /(ميلاد|تاريخ|dob|birth|date)/.test(n)) {
        mapping.dob = i;
      }
    });
    if (mapping.name === -1 && headers.length >= 1) mapping.name = 0;
    if (mapping.className === -1 && headers.length >= 2) mapping.className = 1;
    if (mapping.dob === -1 && headers.length >= 3) mapping.dob = 2;
    return mapping;
  }

  STP.xlsx = {
    generateXlsxBlob,
    generateCsvBlob,
    parseSpreadsheetFile,
    parseCsvText,
    detectColumns,
  };
})(window);
