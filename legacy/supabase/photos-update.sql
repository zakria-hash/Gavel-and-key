-- Run this once in the Supabase SQL Editor to add the extra gallery photos to the 6 sample lots.
update properties set photos = array['assets/img/georgian.jpg', 'assets/img/georgian-living.jpg', 'assets/img/georgian-kitchen.jpg'] where name = 'The Georgian';
update properties set photos = array['assets/img/cottage.jpg', 'assets/img/cottage-living.jpg', 'assets/img/cottage-kitchen.jpg'] where name = 'Orchard Cottage';
update properties set photos = array['assets/img/penthouse.jpg', 'assets/img/penthouse-living.jpg', 'assets/img/penthouse-bedroom.jpg', 'assets/img/penthouse-terrace.jpg'] where name = 'Skyline Penthouse';
update properties set photos = array['assets/img/victorian.jpg', 'assets/img/victorian-living.jpg', 'assets/img/victorian-kitchen.jpg'] where name = '14 Marlborough Terrace';
update properties set photos = array['assets/img/coastal.jpg', 'assets/img/coastal-living.jpg', 'assets/img/coastal-kitchen.jpg'] where name = 'Harbour Cottage';
update properties set photos = array['assets/img/family.jpg', 'assets/img/family-living.jpg', 'assets/img/family-kitchen.jpg', 'assets/img/family-garden.jpg'] where name = 'Larchwood House';
