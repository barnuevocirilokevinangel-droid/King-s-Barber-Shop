export const endpoints = {
  Nubefact: /^https:\/\/api\.nubefact\.com\/api\/v1\/[\w-]+\/?$/,
  APISUNAT: /^https:\/\/back\.apisunat\.com\/personas\/v1\/sendBill$/,
};
export function taxes(items: { price: number }[]) {
  const cents = items.reduce((n, x) => n + Math.round(x.price * 100), 0);
  const base = Math.round((cents * 100) / 118);
  return { base: base / 100, igv: (cents - base) / 100, total: cents / 100 };
}

export function configured(v: {
  provider: keyof typeof endpoints;
  endpoint: string;
  ruc: string;
  name: string;
  address: string;
  personaId: string;
}) {
  return (
    /^\d{11}$/.test(v.ruc) &&
    v.name.trim() &&
    v.address.trim() &&
    endpoints[v.provider].test(v.endpoint) &&
    (v.provider !== 'APISUNAT' || !!v.personaId)
  );
}
