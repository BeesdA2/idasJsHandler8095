// DVS: rijbewijscheck bij RDW (Document Verificatie Systeem).
// documentVerificatie: aangeroepen door DVS002 (POST, gegevens in de body), via DVSREG (DVS001D) en GM254.
const isLokaal = (s) => {
  const adres = String(s.remoteAddress).replace('::ffff:', '');
  return adres === '127.0.0.1' || adres === '::1';
};
const MAX_BODY = 4 * 1024;
const fout = (omschrijving) => ({ Foutmelding: 'iDas', Omschrijving: omschrijving, Code: '', Rijbewijsgeldig: '', Melding: '' });

// Body van een POST lezen (zonder body-parser in app.js), maximaal MAX_BODY bytes
function leesBody(req) {
  return new Promise((resolve, reject) => {
    const delen = [];
    let lengte = 0;
    req.on('data', (d) => {
      lengte += d.length;
      if (lengte > MAX_BODY) { reject(new Error('te groot')); req.destroy(); return; }
      delen.push(d);
    });
    req.on('end', () => resolve(Buffer.concat(delen).toString('utf8')));
    req.on('error', reject);
  });
}

async function documentVerificatie(req, res) {
  // DVS002 draait op dezelfde machine en roept 127.0.0.1 aan; andere aanroepers weigeren
  if (!isLokaal(req.socket)) {
    return fout('DVS mag alleen vanaf de IBM i zelf worden aangeroepen.');
  }
  // Rijbewijsnummer en geboortedatum nooit via de URL: alleen POST met JSON-body
  if (req.method !== 'POST') {
    return fout('Gebruik POST.');
  }
  let invoer;
  try {
    invoer = JSON.parse(await leesBody(req));
  } catch (e) {
    return fout('Ongeldige aanvraag.');
  }
  let antwoord;
  try {
    // Pas hier laden: een fout in DVS mag de andere modules op deze poort niet raken
    const dvs = require('../../../DVS/js/documentVerificatie.js');
    antwoord = await dvs.documentVerificatie({
      library: invoer.library, filiaal: invoer.filiaal,
      rijbewijsnummer: invoer.rijbewijsnummer, geboortedatum: invoer.geboortedatum
    });
  } catch (e) {
    antwoord = fout('DVS module kan niet worden geladen.');
    console.error('DVS laden mislukt: ' + e.message);
  }
  // Geen rijbewijsnummer, geboortedatum, gebruiker of wachtwoord loggen
  console.log(new Date().toLocaleString() + ' DVS library: ' + invoer.library + ' filiaal: ' + invoer.filiaal
    + ' resultaat: ' + (antwoord.Foutmelding ? antwoord.Foutmelding + ' - ' + antwoord.Omschrijving
      : 'geldig: ' + antwoord.Rijbewijsgeldig));
  return antwoord;
}

module.exports = { documentVerificatie };
