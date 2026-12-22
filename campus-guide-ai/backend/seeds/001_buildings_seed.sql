-- Local seed generated from src/data/campusData.js (32 source records).
-- PostgreSQL generates UUIDs via the buildings.id default. Existing names are left unchanged.

INSERT INTO buildings (name, type, description, latitude, longitude, zone, is_verified)
VALUES
  -- Source frontend slug: ganga-block
  ('Ganga Block', 'Administrative', 'Administrative and university office area.', NULL, NULL, 'Administrative Zone', TRUE),
  -- Source frontend slug: krishna-block
  ('Krishna Block', 'Administrative', 'University administrative and digital services area.', NULL, NULL, 'Administrative Zone', TRUE),
  -- Source frontend slug: yamuna-block
  ('Yamuna Block', 'Administrative', 'Administrative block on the Mangalayatan University campus.', NULL, NULL, 'Administrative Zone', TRUE),
  -- Source frontend slug: kaveri-block
  ('Kaveri Block', 'Administrative', 'Administrative block on the Mangalayatan University campus.', NULL, NULL, 'Administrative Zone', TRUE),
  -- Source frontend slug: deans-block
  ('Deans'' Block', 'Administrative', 'Academic administration and dean offices.', NULL, NULL, 'Administrative Zone', TRUE),
  -- Source frontend slug: central-library
  ('Central Library', 'Library', 'Central university library with books and journals for students and faculty.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: central-computer-centre
  ('Central Computer Centre', 'Computer Centre', 'Central computing facility serving the university campus.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: central-workshop
  ('Central Workshop', 'Workshop', 'Central workshop facility associated with academic and technical activities.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: moot-court
  ('Moot Court', 'Academic Facility', 'Moot court facility for legal education and activities.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: studio
  ('Studio', 'Academic Facility', 'University studio facility.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: art-gallery
  ('Art Gallery', 'Academic Facility', 'University art gallery facility.', NULL, NULL, 'Academic Zone', TRUE),
  -- Source frontend slug: mangalayatan-hospital
  ('Mangalayatan Hospital', 'Hospital', 'On-campus hospital providing medical care and emergency support.', NULL, NULL, 'Health Zone', TRUE),
  -- Source frontend slug: ayurveda-medical-college
  ('Ayurveda Medical College & Research Centre', 'Medical College', 'Ayurveda medical education and research facility.', NULL, NULL, 'Health Zone', TRUE),
  -- Source frontend slug: medicinal-garden
  ('Medicinal Garden', 'Health Facility', 'Medicinal garden associated with the university''s health and Ayurveda facilities.', NULL, NULL, 'Health Zone', TRUE),
  -- Source frontend slug: health-centre
  ('Health Centre', 'Health Facility', 'Campus health facility for student and campus healthcare needs.', NULL, NULL, 'Health Zone', TRUE),
  -- Source frontend slug: gomti-sumangalam-boys
  ('Gomti Sumangalam Boys Hostel', 'Hostel', 'Boys'' hostel accommodation at Mangalayatan University.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: gomti-sumangalam-girls
  ('Gomti Sumangalam Girls Hostel', 'Hostel', 'Girls'' hostel accommodation at Mangalayatan University.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: nbh-boys-hostel
  ('NBH Boys Hostel', 'Hostel', 'Boys'' hostel accommodation.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: raj-ratan-boys-hostel
  ('Raj Ratan Boys Hostel', 'Hostel', 'Boys'' hostel accommodation.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: faculty-housing
  ('Faculty Housing', 'Residential Facility', 'Residential facilities for university faculty.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: guest-house
  ('Guest House', 'Residential Facility', 'Guest accommodation facility on campus.', NULL, NULL, 'Residential Zone', TRUE),
  -- Source frontend slug: auditorium
  ('Auditorium', 'Student Facility', 'University auditorium used for campus events and activities.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: cafeteria
  ('Cafeteria', 'Food', 'Campus cafeteria for students and university community.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: mess
  ('Campus Mess', 'Food', 'Campus mess serving vegetarian and Jain food.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: jain-temple
  ('Jain Temple', 'Religious Facility', 'Jain temple located on the university campus.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: sports-grounds
  ('Sports Grounds', 'Sports', 'Campus sports facilities including cricket and basketball areas.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: gyms
  ('Campus Gyms', 'Sports', 'Gym facilities available as part of campus and hostel facilities.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: bank
  ('Bank', 'Service', 'Banking facility available on campus.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: atm
  ('ATM', 'Service', 'ATM facility available on campus.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: post-office
  ('Post Office', 'Service', 'Post office facility available on campus.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: stationery-shop
  ('Stationery Shop', 'Shop', 'Campus stationery shop for student supplies.', NULL, NULL, 'Student Life', TRUE),
  -- Source frontend slug: radio-narad
  ('Radio Narad', 'Student Facility', 'University campus radio facility.', NULL, NULL, 'Student Life', TRUE)
ON CONFLICT (name) DO NOTHING;
