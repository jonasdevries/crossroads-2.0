// tests/helpers/seedCurrencies.js
export async function seedCurrencies(db) {
    await db.query(`
    INSERT INTO public.currencies(code) VALUES
      ('EUR'), ('USD'), ('GBP'), ('CHF'), ('JPY'),
      ('AUD'), ('CAD'), ('NOK'), ('SEK'), ('DKK'),
      ('PLN'), ('CZK'), ('HUF'), ('TRY'), ('CNY'),
      ('HKD'), ('SGD'), ('ZAR'), ('MXN'), ('BRL')
    ON CONFLICT (code) DO NOTHING
  `);
}
