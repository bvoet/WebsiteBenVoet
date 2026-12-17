-- The four pieces already listed in the landing page's Credits. Public, since they're on the site.
-- Year, serial and strings are left empty: fill them in from the app or the page.
INSERT INTO gear (id, category, make, model, notes, is_public, created_at, updated_at) VALUES
  ('8f0d6a52-4b1e-4c7a-9d0e-1a2b3c4d5e01', 'guitar', 'Epiphone', 'Les Paul Standard', 'Bigsby B7 vibrato', 1, 1797465600000, 1797465600000),
  ('8f0d6a52-4b1e-4c7a-9d0e-1a2b3c4d5e02', 'guitar', 'Fender', 'American Vintage II Telecaster Thinline', 'Semi-hollow with f-hole', 1, 1797465600000, 1797465600000),
  ('8f0d6a52-4b1e-4c7a-9d0e-1a2b3c4d5e03', 'effects', 'Valeton', 'GP-200', 'Multi-effects and amp modeler', 1, 1797465600000, 1797465600000),
  ('8f0d6a52-4b1e-4c7a-9d0e-1a2b3c4d5e04', 'amp', 'Vox', 'Pathfinder 15 (V9168)', '15-watt combo', 1, 1797465600000, 1797465600000);
