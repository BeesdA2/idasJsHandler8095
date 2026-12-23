var glob = require('glob');
var express = require('express');

var router = express.Router();
var module_dict = Object.create(null);

// Alle modules in ./modules laden, sleutel = bestandsnaam zonder .js
glob.sync('./modules/*.js').forEach(function (file) {
  let dash = file.split('/');
  if (dash.length == 3) {
    let dot = dash[2].split('.');
    if (dot.length == 2) {
      module_dict[dot[0]] = require('.' + file);
    }
  }
});

// Zoekt de functie op bij 'functienaam(req,res)'. Voert nooit tekst uit de URL uit.
function zoekFunctie(nodeJsPgm, nodeJsFunction) {
  const m = /^\s*(\w+)\s*\(\s*req\s*,\s*res\s*\)\s*;?\s*$/.exec(String(nodeJsFunction));
  const mod = module_dict[nodeJsPgm];
  if (!m || !mod || !Object.prototype.hasOwnProperty.call(mod, m[1])) return null;
  return typeof mod[m[1]] === 'function' ? mod[m[1]] : null;
}

// GET zoals altijd; POST voor gegevens die niet in de URL mogen (bijv. het certificaatwachtwoord van OKR).
// De module leest de body zelf; module en functie komen ook bij POST uit de URL.
router.get('/:nodeJsPgm', verwerk);
router.post('/:nodeJsPgm', verwerk);

async function verwerk(req, res) {
  const functie = zoekFunctie(req.params.nodeJsPgm, req.query.nodeJsFunction);
  if (!functie) {
    console.error(new Date().toLocaleString() + ' Geweigerd: module ' + JSON.stringify(req.params.nodeJsPgm)
      + ' functie ' + JSON.stringify(req.query.nodeJsFunction));
    return res.status(400).json({ message: 'Onbekende module of functie' });
  }
  try {
    return res.json(await functie(req, res));
  } catch (e) {
    console.error(new Date().toLocaleString() + ' Fout in ' + req.params.nodeJsPgm + ': ' + (e && e.stack || e));
    if (!res.headersSent) return res.status(500).json({ message: 'Fout in module ' + req.params.nodeJsPgm });
  }
}

module.exports = router;
