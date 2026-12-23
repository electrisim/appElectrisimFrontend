// Newsletter opt-in of the registration form: adds the address to the same Brevo list as the
// newsletter form on electrisim.com. Only called when the visitor ticked the box.
const BREVO_FORM = 'https://44814328.sibforms.com/serve/MUIFABT9HLTSqy5odI757EcEbSBySLxLCJKOtgcSHsDwGxRxvKDzglJXMkl_pzB76UYlDUjl_Q74vcUt5FOZvk65Dv8KhX_9-1CBd8AvWxyYJkmH1dg0Kmfi8Kg9CIImmOr7om8rZ_YaXgwcDaLn_Ptlaks0MRkBu8cejOpw75CIcePyKK8BpPriRXOEB40dw5-DpfC89PROXTIAFQ==';

export function subscribeToNewsletter(email) {
    if (!email) return;
    const body = new FormData();
    body.append('EMAIL', email);
    body.append('email_address_check', ''); // Brevo's honeypot field, must stay empty
    body.append('locale', 'en');
    // keepalive: the page moves on right after this. no-cors: the answer is not needed, and signing
    // up must never fail because of the newsletter.
    fetch(BREVO_FORM, { method: 'POST', mode: 'no-cors', keepalive: true, body }).catch(() => {});
}
