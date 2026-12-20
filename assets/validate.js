/*
 * Dashboard Doctor – contact form checks.
 * The same code runs on the website (contact.html) and in the Google Apps
 * Script, so a bot that skips the web page is still checked.
 *
 * DDValidate.check(data) returns null when everything is fine, or
 * { field: 'phone', message: '...' } for the first problem found.
 */
var DDValidate = (function () {
  var VOWELS = /[aeiouy]/i;
  var KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];

  /** Ten-digit US/Canada number, optionally starting with 1. Returns the 10 digits or null. */
  function phoneDigits(raw) {
    var base = raw.replace(/\s*(ext|x)\.?\s*\d+$/i, '');       // drop an extension like "ext 12"
    if (/[a-z]/i.test(base)) return null;                      // any other letters
    var d = base.replace(/\D/g, '');
    if (d.length === 11 && d.charAt(0) === '1') d = d.slice(1);
    if (d.length !== 10) return null;
    if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) return null;      // area code and exchange can't start with 0 or 1
    if (/^(\d)\1{9}$/.test(d)) return null;                    // 5555555555
    if ('01234567890123'.indexOf(d) !== -1 || '98765432109876'.indexOf(d) !== -1) return null; // 2345678901
    if (/^\d{3}555\d{4}$/.test(d) && /^01\d\d$/.test(d.slice(6))) return null; // 555-01xx fictional numbers
    return d;
  }

  function hasKeyboardRun(word) {
    var w = word.toLowerCase();
    for (var r = 0; r < KEYBOARD_ROWS.length; r++) {
      var row = KEYBOARD_ROWS[r], rev = row.split('').reverse().join('');
      // 4 keys in a row on the middle and bottom rows (asdf, zxcv) never make English words;
      // the top rows need 5, because words like "property" contain "erty".
      var len = (row === 'asdfghjkl' || row === 'zxcvbnm') ? 4 : 5;
      for (var i = 0; i + len <= w.length; i++) {
        var piece = w.substr(i, len);
        if (row.indexOf(piece) !== -1 || rev.indexOf(piece) !== -1) return true;
      }
    }
    return false;
  }

  /** Looks like a car part number, trouble code, model or VIN rather than noise. */
  function isCarCode(word) {
    return /^[a-z]{1,4}-?\d{1,5}[a-z]{0,3}$/i.test(word) ||   // P0420, F-150, U0100, RX350, C300
           /^\d{1,4}[a-z]{1,6}$/i.test(word) ||               // 4Runner, 3series, 2WD, 5W30 style
           /^\d{1,2}(\.\d)?l$/i.test(word) ||                  // 2.0L, 5L
           /^[a-hj-npr-z0-9]{17}$/i.test(word);                // VIN (no I, O, Q)
  }

  /** True when a single word looks like random typing. */
  function isGibberishWord(word) {
    var w = word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
    if (!w) return false;
    var hasDigit = /\d/.test(w), hasLetter = /[a-z]/i.test(w);
    if (hasDigit && hasLetter && isCarCode(w)) return false;   // P0420, F-150, a VIN
    if (/(.)\1{3,}/i.test(w)) return true;                     // aaaa, 1111
    if (hasKeyboardRun(w)) return true;                        // asdf, qwert, 12345 runs
    if (hasDigit && hasLetter) {
      return (w.match(/[a-z]\d|\d[a-z]/gi) || []).length >= 2; // x7k2m9
    }
    if (hasDigit) return w.length > 12;                        // very long digit strings
    if (w.length >= 5 && !VOWELS.test(w)) return true;          // zxcvb, kjhgf
    if (/[bcdfghjklmnpqrstvwxz]{6,}/i.test(w)) return true;     // six consonants in a row
    return false;
  }

  /** True when a block of text is mostly random letters or numbers. */
  function looksLikeGibberish(text, opts) {
    opts = opts || {};
    var words = text.split(/[\s,;:\/()]+/).filter(function (w) { return /[a-z0-9]/i.test(w); });
    if (!words.length) return true;
    var bad = words.filter(isGibberishWord).length;
    if (bad / words.length > (opts.maxBadShare || 0.34)) return true;
    var letters = text.replace(/[^a-z]/gi, '');
    if (letters.length >= 15) {
      var vowels = letters.replace(/[^aeiouy]/gi, '').length;
      if (vowels / letters.length < 0.2) return true;          // English is roughly 35-45% vowels
    }
    return false;
  }

  function check(data) {
    var name = String(data.name || '').trim();
    var phone = String(data.phone || '').trim();
    var email = String(data.email || '').trim();
    var vehicle = String(data.vehicle || '').trim();
    var message = String(data.message || '').trim();

    if (!name) return { field: 'name', message: 'Please enter your name.' };
    if (!/^[a-zA-Z\u00C0-\u024F][a-zA-Z\u00C0-\u024F .'\-]*$/.test(name) || name.replace(/[^a-z\u00C0-\u024F]/gi, '').length < 2) {
      return { field: 'name', message: 'Please enter your name using letters only.' };
    }
    if (name.split(/\s+/).some(isGibberishWord)) return { field: 'name', message: 'Please enter your real name.' };

    if (!phone && !email) return { field: 'phone', message: 'Please add a phone number or email so we can reach you.' };
    if (phone && !phoneDigits(phone)) {
      return { field: 'phone', message: 'Please enter a full 10-digit phone number, including the area code.' };
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
      return { field: 'email', message: 'That email address doesn\u2019t look right.' };
    }

    if (vehicle && looksLikeGibberish(vehicle, { maxBadShare: 0.5 })) {
      return { field: 'vehicle', message: 'Please enter the year, make and model, for example 2016 Ford F-150.' };
    }

    if (!message) return { field: 'message', message: 'Please tell us what\u2019s going on with the vehicle.' };
    if (message.replace(/[^a-z]/gi, '').length < 6 || message.split(/\s+/).length < 2) {
      return { field: 'message', message: 'Please describe the problem in a few words.' };
    }
    if (looksLikeGibberish(message)) {
      return { field: 'message', message: 'We couldn\u2019t read that message. Please describe the problem in plain words.' };
    }
    return null;
  }

  return { check: check, phoneDigits: phoneDigits, looksLikeGibberish: looksLikeGibberish };
})();
