// OKR: registreren kilometerstand bij RDW en beheer van het RDW-certificaat.
// registrerenKmstand: aangeroepen door Universal Handler OKRREG en OKR002 (GET).
// opslaanCertificaat: aangeroepen door OKR002 vanuit GM254 (POST, wachtwoord in de body).
const isLokaal = (s) => {
  const adres = String(s.remoteAddress).replace('::ffff:', '');
  return adres === '127.0.0.1' || adres === '::1';
};
const MAX_BODY = 10 * 1024;

async function registrerenKmstand(req, res) {
  // OKRREG/OKR002 draaien op dezelfde machine en roepen 127.0.0.1 aan; andere aanroepers weigeren
  if (!isLokaal(req.socket)) {
    return { Foutmelding: 'iDas', Omschrijving: 'OKR mag alleen vanaf de IBM i zelf worden aangeroepen.', Registratiedatumtijd: '' };
  }
  const { library, filiaal, kenteken, kmstand } = req.query;
  let antwoord;
  try {
    // Pas hier laden: een fout in OKR mag de andere modules op deze poort niet raken
    const okr = require('../../../OKR/js/registrerenKmstand.js');
    antwoord = await okr.registrerenKmstand({ library, filiaal, kenteken, kmstand });
  } catch (e) {
    antwoord = { Foutmelding: 'iDas', Omschrijving: 'OKR module kan niet worden geladen.', Registratiedatumtijd: '' };
    console.error('OKR laden mislukt: ' + e.message);
  }
  // Geen gebruiker, wachtwoord of SOAP-bericht loggen
  console.log(new Date().toLocaleString() + ' OKR library: ' + library + ' filiaal: ' + filiaal
    + ' kenteken: ' + kenteken + ' kmstand: ' + kmstand + ' resultaat: '
    + (antwoord.Registratiedatumtijd ? 'OK ' + antwoord.Registratiedatumtijd : antwoord.Foutmelding + ' - ' + antwoord.Omschrijving));
  return antwoord;
}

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

async function opslaanCertificaat(req, res) {
  if (!isLokaal(req.socket)) {
    return { Foutmelding: 'iDas', Omschrijving: 'Alleen vanaf de IBM i zelf toegestaan.' };
  }
  // Wachtwoord nooit via de URL: alleen POST met JSON-body
  if (req.method !== 'POST') {
    return { Foutmelding: 'iDas', Omschrijving: 'Gebruik POST.' };
  }
  let invoer;
  try {
    invoer = JSON.parse(await leesBody(req));
  } catch (e) {
    return { Foutmelding: 'iDas', Omschrijving: 'Ongeldige aanvraag.' };
  }
  let antwoord;
  try {
    const certificaat = require('../../../OKR/js/certificaat.js');
    antwoord = await certificaat.opslaan({
      library: invoer.library, nummer: invoer.nummer, wachtwoord: invoer.wachtwoord,
      gebruiker: invoer.gebruiker
    });
  } catch (e) {
    antwoord = { Foutmelding: 'iDas', Omschrijving: 'OKR module kan niet worden geladen.' };
    console.error('OKR laden mislukt: ' + e.message);
  }
  // Nooit het wachtwoord loggen
  console.log(new Date().toLocaleString() + ' OKR certificaat library: ' + invoer.library + ' nummer: ' + invoer.nummer
    + ' gebruiker: ' + invoer.gebruiker + ' resultaat: ' + (antwoord.Foutmelding || 'OK') + ' - ' + antwoord.Omschrijving);
  return antwoord;
}

module.exports = { registrerenKmstand, opslaanCertificaat };
