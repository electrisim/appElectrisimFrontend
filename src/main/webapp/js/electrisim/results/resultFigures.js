/**
 * How study results look on the diagram: a few figures with their units beside the element, without a frame, as in the
 * network diagrams of PowerFactory. Before the first study there is nothing.
 *
 * What a study writes into a result cell is "Name\nP[MW]: 1.000\nQ[MVar]: …" (loadFlow.js, shortCircuit.js, …). That text
 * is kept in the style of the cell (elxxxFull). It shows as a tooltip and opens in place on a double-click (elxxxOpen).
 * The view computes the label from it, so results in older diagrams, saved as dashed boxes, look the same.
 *
 * resultBoxes.js owns the cells, resultLayout.js finds their places.
 */
(function (root) {
    'use strict';

    var EMPTY_TEXT = 'Click Simulate to generate results';
    var FONT_SIZE = 9;
    var LINE_HEIGHT = 11;
    /** In the style of cells that hold the look and the label of this file; others are drawn with them by the view. */
    var MARK = 'elxxxFigures';
    var TONES = { bad: '#e53935', warn: '#d96500', good: '#2e8b34' };
    var KEEP_KEYS = ['connectedTo', 'placeholderId', 'elxxxFull', 'elxxxOpen'];

    // ----- numbers

    /** The digits a study gave after the point; a change of unit must not add any. */
    function decimalsOf(raw) {
        var m = /\.(\d+)/.exec(String(raw));
        return m ? m[1].length : 0;
    }

    /** 1.50 and −0.25 with a real minus sign; never "−0.0". */
    function fixed(n, digits) {
        var s = Math.abs(n).toFixed(digits);
        return (n < 0 && Number(s) !== 0 ? '\u2212' : '') + s;
    }

    function isZero(value) {
        return !/[1-9]/.test(value);
    }

    /**
     * Values of one kind in the unit that suits the largest: 0.223 MW reads 223 kW.
     * @param {string[]} raw   as the study wrote them
     * @param {string[]} units from the unit of the study down, a factor of 1000 apart
     */
    function inSuitableUnit(raw, units) {
        var largest = Math.max.apply(null, raw.map(function (r) { return Math.abs(Number(r)) || 0; }));
        var step = 0;
        while (largest > 0 && largest * Math.pow(1000, step) < 0.9995 && step < units.length - 1) step++;
        return raw.map(function (r) {
            var n = Number(r) * Math.pow(1000, step);
            var known = Math.max(0, decimalsOf(r) - 3 * step);
            var value = fixed(n, Math.min(known, Math.abs(n) >= 10 ? 1 : 2));
            return { value: isZero(value) ? '0' : value, unit: units[step] };
        });
    }

    function kilovolts(raw) {
        var n = Math.abs(Number(raw));
        return fixed(Number(raw), Math.min(decimalsOf(raw), n >= 100 ? 1 : n >= 1 ? 2 : 3));
    }

    // ----- reading the text of a study

    var NUMBER = '(-?\\d+(?:\\.\\d+)?(?:e[-+]?\\d+)?)';

    function linesOf(text) {
        return String(text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    }

    var compiled = {};

    /** The groups of the first pattern, in their order, that a line matches; [all, …] or null. # stands for a number. */
    function find(lines, patterns) {
        for (var p = 0; p < patterns.length; p++) {
            var re = compiled[patterns[p]] || (compiled[patterns[p]] = new RegExp(patterns[p].replace('#', NUMBER), 'i'));
            for (var i = 0; i < lines.length; i++) {
                var m = re.exec(lines[i]);
                if (m) return m;
            }
        }
        return null;
    }

    /** "P_from[MW]: 1.2 (note)" as { name, unit, value, note }; null for a line in words. */
    function readQuantity(line) {
        var m = /^(.*?)\s*\[([^\[\]]+)\]\s*:\s*(\S+)\s*(.*)$/.exec(line);
        return m && m[1] ? { name: m[1], unit: m[2], value: m[3], note: m[4] } : null;
    }

    function unitName(unit) {
        return { pu: 'p.u.', mvar: 'Mvar', kvar: 'kvar', deg: '\u00b0', degree: '\u00b0', ohm: '\u03a9' }[String(unit).toLowerCase()] || unit;
    }

    /** Limits of the colours that a load flow gives busbars and branches (utils/applyLoadFlowResults.js). */
    function voltageTone(pu) {
        var v = parseFloat(Number(pu).toFixed(2));
        return v >= 1.1 || v <= 0.9 ? 'bad' : v > 1.05 || v <= 0.95 ? 'warn' : '';
    }

    function loadingTone(percent) {
        var v = parseFloat(Number(percent).toFixed(1));
        return v > 100 ? 'bad' : v > 80 ? 'warn' : '';
    }

    var POWER = {
        // Two ends: the figures count from the first one, so the sign tells a direction.
        p: ['^P_HV\\[MW\\]:\\s*#', '^P_from\\[MW\\]:\\s*#', '^P\\[(?:M|k)W\\]:\\s*#', '^P flow:.*\\(\\s*#\\s*MW\\)', '^@[^:]*:\\s*P=\\s*#'],
        q: ['^Q_HV\\[MVar\\]:\\s*#', '^Q_from\\[MVar\\]:\\s*#', '^Q\\[(?:M|k)Var\\]:\\s*#', '^Q\\s*=\\s*#', '^@[^:]*:.*\\bQ=\\s*#', '^q_mvar:\\s*#'],
        zeroQ: ['^(?:@[^:]*:\\s*)?Q\u22480']
    };

    function powerFigures(lines) {
        var p = find(lines, POWER.p);
        var q = find(lines, POWER.q);
        var idle = !p && find(lines, ['^P flow:\\s*\u2248']);
        var kilo = !!find(lines, ['^P\\[kW\\]', '^Q\\[kVar\\]']);
        var branch = !!(idle || (p && /^P_HV|^P_from|^P flow|^@/i.test(p[0])));
        var raw = [];
        var kinds = [];
        if (p || idle) { raw.push(p ? p[1] : '0'); kinds.push('p'); }
        if (q) { raw.push(q[1]); kinds.push('q'); }
        var scaled = [['p', ['MW', 'kW', 'W']], ['q', ['Mvar', 'kvar', 'var']]].reduce(function (all, k) {
            all[k[0]] = inSuitableUnit(raw, kilo ? k[1].slice(1) : k[1]);
            return all;
        }, {});
        var out = kinds.map(function (kind, i) {
            var f = scaled[kind][i];
            return { kind: kind, value: f.value, unit: f.unit, branch: branch };
        });
        if (!q && (p || idle) && find(lines, POWER.zeroQ)) out.push({ kind: 'q', value: '0', unit: out[0].unit.replace('W', 'var'), branch: branch });
        // Capacitors, reactors: only the reactive power counts.
        if (out.length === 2 && isZero(out[0].value) && !isZero(out[1].value) && !branch) out.shift();
        return out;
    }

    /** Three windings: the power of each, without the reactive power. */
    function windingFigures(lines) {
        var rows = ['HV', 'MV', 'LV'].map(function (side) { return find(lines, ['^' + side + ':\\s*P=\\s*#']); });
        if (!rows[0] || !rows[1]) return [];
        var used = rows.filter(Boolean);
        var scaled = inSuitableUnit(used.map(function (m) { return m[1]; }), ['MW', 'kW', 'W']);
        return used.map(function (m, i) { return { label: m[0].slice(0, 2).toUpperCase(), value: scaled[i].value, unit: scaled[i].unit }; });
    }

    /** Lines of one name each with a value in kA, as currents: [pattern, label]. */
    function currentFigures(lines, list) {
        return list.map(function (item) {
            var m = find(lines, ['^' + item[0] + '\\[kA\\]:\\s*#']);
            return m && { label: item[1], raw: m[1] };
        }).filter(Boolean).map(function (f) {
            var c = inSuitableUnit([f.raw], ['kA', 'A'])[0];
            return { label: f.label, value: c.value, unit: c.unit };
        });
    }

    function voltageFigures(lines) {
        var out = [];
        var kv = find(lines, ['^U\\[kV\\]:\\s*#']);
        var pu = find(lines, ['^(?:U|Um|V|vm)\\[pu\\]:\\s*#', '^vm_pu:\\s*#']);
        var angle = find(lines, ['^(?:U|va)\\[deg(?:ree)?\\]:\\s*#']);
        if (kv) out.push({ value: kilovolts(kv[1]), unit: 'kV' });
        if (pu) out.push({ value: fixed(Number(pu[1]), 3), unit: 'p.u.', tone: voltageTone(pu[1]) });
        if (angle) out.push({ value: fixed(Number(angle[1]), 1), unit: '\u00b0' });
        return out;
    }

    /** What the figures alone would hide: a controller at its limit, a tap that moved. */
    function noteFigures(lines, all) {
        var out = [];
        var tap = find(lines, ['tap_pos(?:\\s*\\(after control\\))?:\\s*(-?[\\d.]+)(?:\\s*\u2192\\s*(-?[\\d.]+))?']);
        if (tap) out.push({ text: 'tap ' + fixed(Number(tap[1]), 0) + (tap[2] != null ? '\u2192' + fixed(Number(tap[2]), 0) : '') });
        var step = find(lines, ['^step:\\s*(\\d+)(?:\\s*\u2192\\s*(\\d+))?\\s*\\[0\u2026(\\d+)\\]']);
        if (step && Number(step[3]) > 1) out.push({ text: 'step ' + step[1] + (step[2] ? '\u2192' + step[2] : '') });
        var limit = find(lines, ['^Q at (min|max) limit']);
        if (limit) out.push({ text: 'Q at ' + limit[1] + '. limit', tone: 'warn' });
        if (/NOT held/.test(all)) out.push({ text: 'U band not held', tone: 'warn' });
        if (/Not regulating/.test(all)) out.push({ text: 'not regulating', tone: 'warn' });
        if (/worst-case N-1/.test(all)) out.push({ text: 'worst N-1' });
        return out;
    }

    var known = new Map();

    /**
     * The figures of a study text, in the order they are shown.
     * @returns {{ name: string, body: string[], sender: string, figures: Array<{label?, value?, unit?, text?, tone?, kind?, branch?}> }}
     *          sender: the end a branch takes its power from, where the study names it and gives no sign
     */
    function readResult(text) {
        if (!known.has(text)) {
            if (known.size > 3000) known.clear();       // labels are read again with every zoom, studies are not
            known.set(text, interpret(text));
        }
        return known.get(text);
    }

    function interpret(text) {
        var lines = linesOf(text);
        var name = lines[0] || '';
        // Under the name an element can carry its internal name in brackets (formatResultNameHeader).
        var body = lines.slice(/^\([^()]*\)$/.test(lines[1] || '') && !/N-1/.test(lines[1]) ? 2 : 1);
        var all = body.join('\n');
        var figures;

        if (/^ikss/im.test(all)) {
            figures = currentFigures(body, [['ikss', 'I\u2033k'], ['ikss_hv', 'HV'], ['ikss_mv', 'MV'], ['ikss_lv', 'LV'], ['ip', 'ip'], ['ith', 'Ith']]);
        } else if (/^I(?:\u00bd| int| HV)/m.test(all)) {
            figures = currentFigures(body, [['I\u00bd sym', 'I\u00bd'], ['I HV', 'HV'], ['I LV', 'LV'], ['I\u00bd peak', 'peak'], ['I int', 'int.']]);
        } else if (/^Vdur\[pu\]/m.test(all)) {
            var during = find(body, ['^Vdur\\[pu\\]:\\s*#']);
            var dip = find(body, ['^Dip\\[%\\]:\\s*#']);
            figures = [];
            if (during) figures.push({ label: 'start', value: fixed(Number(during[1]), 3), unit: 'p.u.' });
            if (dip) figures.push({ label: 'dip', value: fixed(Number(dip[1]), 1), unit: '%' });
            if (/^(?:PASS|FAIL)$/m.test(all)) figures.push(/^FAIL$/m.test(all) ? { text: 'FAIL', tone: 'bad' } : { text: 'PASS', tone: 'good' });
        } else if (/^IE\s+[\d.]/m.test(all)) {
            var ppe = /^PPE Cat\s+(\S+)/m.exec(all);
            figures = [{ value: fixed(Number(find(body, ['^IE\\s+#'])[1]), 1), unit: 'cal/cm\u00b2' }];
            if (ppe) figures.push({ text: 'PPE cat. ' + ppe[1] });
        } else if (/^closed: false/im.test(all)) {
            figures = [{ text: 'open' }];
        } else {
            var windings = windingFigures(body);
            var power = windings.length ? windings : powerFigures(body);
            var node = /^U\[kV\]:|^U\[deg(?:ree)?\]:/m.test(all) && !/^Um\[pu\]:/m.test(all);
            var loading = find(body, ['^loading(?:\\[%\\])?:\\s*#']);
            figures = node ? voltageFigures(body) : power.length ? power : voltageFigures(body);
            if (loading) figures.push({ value: fixed(Number(loading[1]), 1), unit: '%', tone: loadingTone(loading[1]) });
            if (!node && !power.length) figures = figures.concat(currentFigures(body, [['i_HV', 'HV'], ['i_MV', 'MV'], ['i_LV', 'LV']]));
            figures = figures.concat(noteFigures(body, all));
        }
        if (!figures.length) figures = otherFigures(body.length ? body : lines);
        var flow = /^P_(?:HV|from)\[/m.test(all) ? null : /^P flow:\s*(.*?)\s*\u2192/m.exec(all);
        return { name: name, body: body, sender: flow ? flow[1] : '', figures: figures };
    }

    /** A text of another kind: its first three lines. */
    function otherFigures(lines) {
        return lines.slice(0, 3).map(function (line) {
            var q = readQuantity(line);
            if (q && isFinite(Number(q.value))) return { label: q.name.replace(/_/g, ' '), value: fixed(Number(q.value), Math.min(3, decimalsOf(q.value))), unit: unitName(q.unit) };
            return { text: line.length > 30 ? line.slice(0, 29) + '\u2026' : line };
        });
    }

    // ----- drawing

    function escapeHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function toned(html, tone) {
        return tone ? '<font color="' + TONES[tone] + '"><b>' + html + '</b></font>' : html;
    }

    var TABLE = '<table class="elxxx-figures" border="0" cellspacing="0" cellpadding="0">';

    /** A branch with a known direction: an arrow shows which way the power runs, so its sign goes. */
    function directed(result, arrow) {
        var p = result.figures.filter(function (f) { return f.kind === 'p' && f.branch; })[0];
        if (!arrow || !p || isZero(p.value)) return result.figures;
        var back = p.value.charAt(0) === '\u2212';
        var sign = arrow(back, result.sender);
        if (!sign) return result.figures;
        return result.figures.map(function (f) {
            if (!f.branch) return f;
            var value = f.value;
            if (back) value = value.charAt(0) === '\u2212' ? value.slice(1) : isZero(value) ? value : '\u2212' + value;
            return { value: value, unit: f.unit, tone: f.tone, arrow: f === p ? sign : '' };
        });
    }

    /**
     * The label of a result cell.
     * @param {string} text of the study
     * @param {{ open?: boolean, withName?: boolean, arrow?: (back: boolean, sender?: string) => string }} opts
     *        withName: the element has no name of its own on the diagram; arrow: the sign for the direction of the power,
     *        from its sign (back) and the name of the sending end, if the study gives one
     */
    function labelHtml(text, opts) {
        var result = readResult(text);
        if (opts && opts.open) return detailsHtml(result);
        var figures = directed(result, opts && opts.arrow);
        var labels = figures.some(function (f) { return f.label; });
        var rows = figures.map(function (f) {
            if (f.text != null) return '<tr><td colspan="' + (labels ? 3 : 2) + '">' + toned(escapeHtml(f.text), f.tone) + '</td></tr>';
            var unit = f.unit === '\u00b0' ? f.unit : '&nbsp;' + escapeHtml(f.unit);
            return '<tr>' + (labels ? '<td align="left">' + escapeHtml(f.label || '') + '&nbsp;</td>' : '') +
                '<td align="right">' + (f.arrow ? f.arrow + '&nbsp;' : '') + toned(escapeHtml(f.value), f.tone) + '</td><td align="left">' + toned(unit, f.tone) + '</td></tr>';
        });
        var name = opts && opts.withName && result.name ? nameLines(result.name) : [];
        // Not in the table: a long name would pull its columns apart.
        return name.map(function (line) { return '<div class="elxxx-name"><b>' + escapeHtml(line) + '</b></div>'; }).join('') + TABLE + rows.join('') + '</table>';
    }

    /** A name in one or two lines, at a bracket or between words. */
    function nameLines(name) {
        var parts = /^(.{4,24}?)\s*[(,]\s*(.+?)\)?$/.exec(name);
        var words = name.split(/\s+/);
        var lines = [''];
        if (name.length <= 24) return [name];
        if (parts) lines = [parts[1], parts[2]];
        else words.forEach(function (w) {
            var last = lines.length - 1;
            if (lines[last] && lines[last].length + w.length > 23 && last === 0) lines.push(w);
            else lines[last] += (lines[last] ? ' ' : '') + w;
        });
        return lines.map(function (l) { return l.length > 28 ? l.slice(0, 27) + '\u2026' : l; });
    }

    /** Everything the study wrote, one quantity per row. */
    function detailsHtml(result) {
        var rows = ['<tr><td colspan="3"><b>' + escapeHtml(result.name) + '</b></td></tr>'];
        result.body.forEach(function (line) {
            var q = readQuantity(line);
            rows.push(q
                ? '<tr><td align="left">' + escapeHtml(q.name.replace(/_/g, ' ')) + '&nbsp;&nbsp;</td><td align="right">' + escapeHtml(q.value.replace(/^-(?=\d)/, '\u2212')) +
                    '</td><td align="left">&nbsp;' + escapeHtml(unitName(q.unit) + (q.note ? ' ' + q.note : '')) + '</td></tr>'
                : '<tr><td colspan="3" align="left">' + escapeHtml(line) + '</td></tr>');
        });
        return TABLE + rows.join('') + '</table>';
    }

    /** Width of a text in Arial, in units of the font size. */
    function textWidth(s) {
        var w = 0;
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i);
            w += /[\s.,:;'|ijl\u2033()\[\]]/.test(c) ? 0.28 : /[MW%mw\u2192]/.test(c) ? 0.89 : /[A-Z\u2212\u2191\u2193\u2190]/.test(c) ? 0.68 : 0.556;
        }
        return w;
    }

    /** The size of a label as labelHtml() draws it: { w, h }. */
    function labelSize(html, open) {
        var rows = html.split(/<tr>|<div class="elxxx-name">/).slice(1).map(function (row) {
            return row.replace(/^<b>/, '<td colspan="3"><b>').split('<td').slice(1).map(function (cell) {
                var text = cell.slice(cell.indexOf('>') + 1).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
                return { width: textWidth(text) * (/<b>/.test(cell) ? 1.08 : 1), wide: /colspan/.test(cell) };
            });
        });
        var columns = [0, 0, 0];
        var widest = 0;
        rows.forEach(function (row) {
            row.forEach(function (cell, i) {
                if (cell.wide) widest = Math.max(widest, cell.width);
                else columns[i] = Math.max(columns[i], cell.width);
            });
        });
        var w = Math.max(widest, columns[0] + columns[1] + columns[2]) * FONT_SIZE;
        var margin = open ? 12 : 1;
        return { w: Math.ceil(w + margin), h: rows.length * LINE_HEIGHT + (open ? 10 : 0) };
    }

    // ----- the result cells

    function isResult(style) {
        return String(style || '').indexOf('shapeELXXX=Result') >= 0;
    }

    function styleValue(style, key) {
        var m = new RegExp('(?:^|;)' + key + '=([^;]*)').exec(String(style || ''));
        return m ? m[1] : '';
    }

    function isLabel(text) {
        return String(text || '').indexOf('elxxx-figures') >= 0;
    }

    /** Text drawn by versions with a [+] in the box: a summary, not what the study wrote. */
    function isOldSummary(text) {
        return /elxxx-result-toggle|\[\+\]|\[[\u2013-]\]/.test(String(text || ''));
    }

    function isStudyText(text) {
        var s = String(text || '').trim();
        return !!s && s !== EMPTY_TEXT && !isLabel(s) && !isOldSummary(s);
    }

    function encode(text) {
        try { return btoa(unescape(encodeURIComponent(String(text)))); } catch (e) { return ''; }
    }

    function decode(b64) {
        try { return b64 ? decodeURIComponent(escape(atob(b64))) : ''; } catch (e) { return ''; }
    }

    /** What the study wrote for this cell, '' before the first study. */
    function studyText(style, value) {
        var text = value == null ? '' : typeof value === 'string' ? value : String(value.textContent || '');
        if (isStudyText(text)) return text;
        var stored = decode(styleValue(style, 'elxxxFull'));
        if (isStudyText(stored)) return stored;     // older versions kept the text of an empty box, too
        // A summary without its full text (older versions): better than nothing.
        return isOldSummary(text) ? text.replace(/<[^>]+>/g, '').replace(/\s*\[[^\]]{0,2}\]\s*$/, '') : '';
    }

    /**
     * The style of a result cell: figures without a frame, or the complete text on a card.
     * @param {string} side of the element on which the figures stand: left, right, or above or below it
     */
    function look(style, side) {
        var open = styleValue(style, 'elxxxOpen') === '1';
        var shape = /shapeELXXX=(Result\w*)/.exec(style || '');
        var align = { left: 'right', right: 'left' }[side] || 'center';
        var base = 'shapeELXXX=' + (shape ? shape[1] : 'Result') + ';text;html=1;whiteSpace=nowrap;overflow=visible;verticalAlign=middle;' +
            'fontSize=' + FONT_SIZE + ';resizable=0;rotatable=0;connectable=0;editable=0;' + MARK + '=1;' +
            (open ? 'align=center;spacing=0;rounded=1;arcSize=4;fillColor=#ffffff;strokeColor=#94a3b8;fontColor=#1f2937' : 'align=' + align + ';spacing=0');
        return KEEP_KEYS.reduce(function (all, key) {
            var v = styleValue(style, key);
            return v ? all + ';' + key + '=' + v : all;
        }, base);
    }

    /** The tooltip of a result cell: everything the study wrote. */
    function tooltip(cell) {
        var text = studyText(cell.style, cell.value);
        return text && detailsHtml(readResult(text)) + '<div style="margin-top:4px;opacity:.65">Double-click to ' +
            (styleValue(cell.style, 'elxxxOpen') === '1' ? 'close' : 'keep it open') + '</div>';
    }

    // ----- the view

    /**
     * Results in the view of a graph, on the screen, in exports and in print: cells without results are not shown, the
     * others get the look and the label of this file, also those of older diagrams.
     */
    function install(Graph) {
        var proto = Graph && Graph.prototype;
        if (!proto || proto.__electrisimResultFigures) return false;
        proto.__electrisimResultFigures = true;
        var resultOf = function (graph, cell) {
            var style = cell && cell.vertex && cell.style;
            return isResult(style) ? { style: style, text: studyText(style, cell.value) } : null;
        };

        var visible = proto.isCellVisible;
        proto.isCellVisible = function (cell) {
            if (!visible.apply(this, arguments)) return false;
            var r = resultOf(this, cell);
            return !r || !!r.text;
        };

        var getCellStyle = proto.getCellStyle;
        proto.getCellStyle = function (cell) {
            var style = cell && cell.vertex && cell.style;
            if (!isResult(style) || styleValue(style, MARK)) return getCellStyle.apply(this, arguments);
            return this.postProcessCellStyle(this.stylesheet.getCellStyle(look(style), this.stylesheet.getDefaultVertexStyle()));
        };

        var getLabel = proto.getLabel;
        proto.getLabel = function (cell) {
            var r = resultOf(this, cell);
            if (!r || !this.labelsVisible) return getLabel.apply(this, arguments);
            return r.text ? labelHtml(r.text, root.resultLabelOptions ? root.resultLabelOptions(this, cell) : {}) : '';
        };
        return true;
    }

    root.resultFigures = {
        EMPTY_TEXT: EMPTY_TEXT,
        MARK: MARK,
        readResult: readResult,
        labelHtml: labelHtml,
        labelSize: labelSize,
        isStudyText: isStudyText,
        isLabel: isLabel,
        isOldSummary: isOldSummary,
        studyText: studyText,
        encode: encode,
        decode: decode,
        look: look,
        tooltip: tooltip,
        install: install
    };
})(typeof window !== 'undefined' ? window : globalThis);
