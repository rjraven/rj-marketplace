-- RJ's Marketplace: 8 sample listings across categories, in Cebu.
-- Fake example emails only (sellerN@example.com). Photos are free-to-use files from
-- Wikimedia Commons; the credit and license are at the end of each description.
-- Safe to run again: fixed ids + "on conflict do nothing".
-- (Runs as the database owner, so the photo-bucket rule for visitors does not apply here.)

insert into public.listings (id, title, description, price, category, seller_email, image_url, location)
values
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000001',
  'Honda Click 125i scooter, blue, 2022',
  E'Smooth engine, complete papers, registered until next year. 14,000 km. Always serviced at Honda. Price is slightly negotiable for serious buyers.\n\nPhoto: "Honda Click 125 right side" by Addvisor, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Honda_Click_125_right_side.jpg)',
  58000, 'Vehicles', 'seller1@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Honda_Click_125_right_side.jpg?width=960',
  'Toledo City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000002',
  'IBM ThinkPad R51 laptop (works, for students)',
  E'Old but reliable. Good for typing school work and browsing. Battery lasts about 1 hour, comes with charger.\n\nPhoto: "IBM Thinkpad R51" by André Karwath aka Aka, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:IBM_Thinkpad_R51.jpg)',
  4500, 'Electronics', 'seller2@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/IBM_Thinkpad_R51.jpg?width=960',
  'Cebu City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000003',
  'Walden D310e acoustic-electric guitar',
  E'Dreadnought with built-in pickup and tuner. Plays well, new strings. Includes soft case and capo.\n\nPhoto: "00 Walden Acoustic Guitar D310e 01" by Elmschrat, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:00_Walden_Acoustic_Guitar_D310e_01.jpg)',
  7800, 'Musical Instruments', 'seller3@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/00_Walden_Acoustic_Guitar_D310e_01.jpg?width=960',
  'Mandaue City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000004',
  'Rice cooker, 6 cups, red',
  E'Cooks and keeps rice warm. Non-stick pot has no scratches. Moving out, so selling cheap.\n\nPhoto: "Rival Rice Cooker" by Jugo Yokomizo, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Rival_Rice_Cooker.jpg)',
  850, 'Home Goods', 'seller4@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Rival_Rice_Cooker.jpg?width=960',
  'Talisay City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000005',
  'Potted succulents, set of 3 (zebra plant + aloe)',
  E'Healthy and easy to care for. Clay pots included. Perfect for a desk or window.\n\nPhoto: "Potted Succulents (Unsplash)" by Noom Peerapong, CC0 (public domain), via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Potted_Succulents_(Unsplash).jpg)',
  350, 'Garden & Outdoor', 'seller5@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Potted_Succulents_(Unsplash).jpg?width=960',
  'Toledo City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000006',
  'Rubik''s Cube 3x3, original',
  E'Turns smoothly, all stickers complete. Great gift for kids and puzzle fans.\n\nPhoto: "Rubiks cube by keqs" by Lars Karlsson (Keqs), CC BY-SA 3.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Rubiks_cube_by_keqs.jpg)',
  150, 'Toys & Games', 'seller6@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Rubiks_cube_by_keqs.jpg?width=960',
  'Lapu-Lapu City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000007',
  'Leather sneakers, black and white, size 42',
  E'Two pairs, used only a few times. Real leather inside and outside, very comfortable for work.\n\nPhoto: "Professional Sneakers" by Ricardovfo, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Professional_Sneakers_-_Sneakers_for_hostesses,_pilots_and_other_professionals._Comfortable_sneakers_produced_in_leather_inside_and_outside.jpg)',
  1200, 'Apparel', 'seller7@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Professional_Sneakers_-_Sneakers_for_hostesses,_pilots_and_other_professionals._Comfortable_sneakers_produced_in_leather_inside_and_outside.jpg?width=960',
  'Carcar City, Cebu'
),
(
  '6f1c2a10-1b2c-4d3e-8f40-000000000008',
  'Cube 29er mountain bike, hydraulic brakes',
  E'Aluminum frame, size M. Shimano 1x12 gears, hydraulic disc brakes, tubeless-ready wheels. Ready to ride the Cebu trails.\n\nPhoto: "Cube, Cyclingworld Europe 2024, Meerbusch (P1180003)" by Matti Blume, CC BY-SA 4.0, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Cube,_Cyclingworld_Europe_2024,_Meerbusch_(P1180003).jpg)',
  18500, 'Sporting Goods', 'seller8@example.com',
  'https://commons.wikimedia.org/wiki/Special:FilePath/Cube,_Cyclingworld_Europe_2024,_Meerbusch_(P1180003).jpg?width=960',
  'Danao City, Cebu'
)
on conflict (id) do nothing;

-- Spread the sample times out (the insert trigger sets every new row to "now").
update public.listings as l
set created_at = now() - v.age, updated_at = now() - v.age
from (values
  ('6f1c2a10-1b2c-4d3e-8f40-000000000001'::uuid, interval '2 hours'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000002'::uuid, interval '5 hours'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000003'::uuid, interval '1 day'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000004'::uuid, interval '3 hours'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000005'::uuid, interval '2 days'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000006'::uuid, interval '7 hours'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000007'::uuid, interval '4 days'),
  ('6f1c2a10-1b2c-4d3e-8f40-000000000008'::uuid, interval '6 days')
) as v(id, age)
where l.id = v.id
  and l.created_at > now() - interval '1 minute'; -- only right after the first insert
