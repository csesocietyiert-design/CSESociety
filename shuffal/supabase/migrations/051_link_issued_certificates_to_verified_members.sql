-- Correct branch/year values and associate certificates with exact, verified user records.
ALTER TABLE public.issued_certificates
  ADD COLUMN IF NOT EXISTS society_id VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_issued_certificates_society_id
  ON public.issued_certificates (society_id);

UPDATE public.issued_certificates
SET branch_year = CASE certificate_id
  WHEN 'IERT-CSE-98217' THEN 'CSE/3'
  WHEN 'IERT-CSE-45094' THEN NULL
  WHEN 'IERT-CSE-72361' THEN NULL
  WHEN 'IERT-CSE-17948' THEN 'CSE/1'
  WHEN 'IERT-CSE-80523' THEN 'CSE/1'
  WHEN 'IERT-CSE-63719' THEN 'CSE/3'
  WHEN 'IERT-CSE-36480' THEN 'CSE/1'
  WHEN 'IERT-CSE-93902' THEN 'CSE/3'
  WHEN 'IERT-CSE-51847' THEN 'CSE/1'
  WHEN 'IERT-CSE-24615' THEN 'CSE/1'
  WHEN 'IERT-CSE-87394' THEN 'CSE/3'
  WHEN 'IERT-CSE-68150' THEN 'CSE/1'
  WHEN 'IERT-CSE-40728' THEN 'CSE/2'
  WHEN 'IERT-CSE-75983' THEN 'CSE/4'
  WHEN 'IERT-CSE-12569' THEN 'CSE/4'
  WHEN 'IERT-CSE-96431' THEN 'CSE/4'
  WHEN 'IERT-CSE-96432' THEN 'CSE/2'
  ELSE branch_year
END
WHERE certificate_id IN (
  'IERT-CSE-98217', 'IERT-CSE-45094', 'IERT-CSE-72361', 'IERT-CSE-17948',
  'IERT-CSE-80523', 'IERT-CSE-63719', 'IERT-CSE-36480', 'IERT-CSE-93902',
  'IERT-CSE-51847', 'IERT-CSE-24615', 'IERT-CSE-87394', 'IERT-CSE-68150',
  'IERT-CSE-40728', 'IERT-CSE-75983', 'IERT-CSE-12569', 'IERT-CSE-96431',
  'IERT-CSE-96432'
);

UPDATE public.issued_certificates AS certificate
SET society_id = member.cse_id
FROM (VALUES
  ('IERT-CSE-73915', 'Abhay Pratap Singh', '25S2626'),
  ('IERT-CSE-19402', 'Abhishek', '25S2617'),
  ('IERT-CSE-85634', 'Abhishek Upadhyay', '24T2645'),
  ('IERT-CSE-62048', 'Abhitabh Patel', '24T2622'),
  ('IERT-CSE-31759', 'Aditya Chaurasiya', '26F2643'),
  ('IERT-CSE-94820', 'Afsha Hasan', '25S2652'),
  ('IERT-CSE-50371', 'Agrankit Gupta', '26F2634'),
  ('IERT-CSE-26845', 'Ajay Kesarwani', '26F2623'),
  ('IERT-CSE-81903', 'Ajey Anupam Pratap Singh', '25S2667'),
  ('IERT-CSE-43617', 'Amit Kumar', '25S2639'),
  ('IERT-CSE-69528', 'Anjali', '26F2641'),
  ('IERT-CSE-15284', 'Ashish Chauhan', '26F2668'),
  ('IERT-CSE-90476', 'Ashutosh Gupta', '26F2618'),
  ('IERT-CSE-38192', 'Avinash Ojha', '25S2638'),
  ('IERT-CSE-74630', 'Ayush Kumar Pandey', '26F2637'),
  ('IERT-CSE-57914', 'Ayush Patel', '24T2604'),
  ('IERT-CSE-21368', 'Chandra Pratap', '26F2606'),
  ('IERT-CSE-86405', 'Devesh Kumar Kanaujiya', '26F2608'),
  ('IERT-CSE-64829', 'Harsh Dwivedi', '25S2629'),
  ('IERT-CSE-32951', 'Harsh Tiwari', '25S2625'),
  ('IERT-CSE-97143', 'Hemant Singh', '24T2629'),
  ('IERT-CSE-49082', 'Kashish', '25S2630'),
  ('IERT-CSE-16735', 'Kushagra Bhardwaj', '26F2607'),
  ('IERT-CSE-78520', 'Lavkush Verma', '24T2628'),
  ('IERT-CSE-53496', 'Manash Maurya', '26F2614'),
  ('IERT-CSE-28914', 'Mayank Raj Verma', '26F2619'),
  ('IERT-CSE-83067', 'Nikhil Kumar Verma', '24T2627'),
  ('IERT-CSE-61249', 'Nitin Kumar', '24T2639'),
  ('IERT-CSE-35872', 'Palak Maurya', '26F2622'),
  ('IERT-CSE-91604', 'Payal Maurya', '26F2604'),
  ('IERT-CSE-46381', 'Prachi Gaur', '25S2631'),
  ('IERT-CSE-70925', 'Pragya Chaudhari', '26F2621'),
  ('IERT-CSE-18453', 'Prateek Sahu', '26F2628'),
  ('IERT-CSE-89270', 'Priyanshu', '26F2611'),
  ('IERT-CSE-54138', 'Ram Lakhan', '26F2638'),
  ('IERT-CSE-23796', 'Ritesh Kumar Singh', '26F2624'),
  ('IERT-CSE-67812', 'Roshani Prajapati', '26F2642'),
  ('IERT-CSE-41509', 'Sanjeev', '24T2630'),
  ('IERT-CSE-95364', 'Saurabh', '26F2627'),
  ('IERT-CSE-30487', 'Shikha Singh', '26F2644'),
  ('IERT-CSE-76195', 'Shivam Maurya', '26F2659'),
  ('IERT-CSE-58923', 'Shobhit Gond', '24T2642'),
  ('IERT-CSE-14068', 'Shreyash Srivastava', '24T2631'),
  ('IERT-CSE-82741', 'Siddhant', '26F2629'),
  ('IERT-CSE-65390', 'Simaran Kashyap', '25S2635'),
  ('IERT-CSE-39214', 'Sumit Gupta', '25S2660'),
  ('IERT-CSE-92857', 'Suraj Gautam', '26F2650'),
  ('IERT-CSE-47603', 'Surajbhan Maurya', '25S2614'),
  ('IERT-CSE-71489', 'Tanu Thakur', '25S2611'),
  ('IERT-CSE-25930', 'Vikash Kumar', '25S2659'),
  ('IERT-CSE-84176', 'Vikash Patel', '26F2635'),
  ('IERT-CSE-98217', 'Ishan Tripathi', '24T2617'),
  ('IERT-CSE-72361', 'Shivansh Bhardwaj', '25S2653'),
  ('IERT-CSE-80523', 'Aditya Kumar Maurya', '26F2609'),
  ('IERT-CSE-63719', 'Aditya Singh', '24T2602'),
  ('IERT-CSE-93902', 'Ankit Patel', '24T2608'),
  ('IERT-CSE-51847', 'Kaushiki Prajapati', '26F2647'),
  ('IERT-CSE-24615', 'Khushi Pandey', '26F2633'),
  ('IERT-CSE-87394', 'Kirti Singh', '24T2603'),
  ('IERT-CSE-68150', 'Nikhil', '26F2610'),
  ('IERT-CSE-40728', 'Ojas Singh', '25S2602'),
  ('IERT-CSE-12569', 'Siddharth Sahu', '23R2603'),
  ('IERT-CSE-96431', 'Vibhanshu Tiwari', '23R2602'),
  ('IERT-CSE-96432', 'Yashasvi Maurya', '25S2601')
) AS verified_mapping(certificate_id, recipient_name, society_id)
JOIN public.users AS member
  ON member.cse_id = verified_mapping.society_id
 AND lower(btrim(member.name)) = lower(btrim(verified_mapping.recipient_name))
 AND member.is_verified IS TRUE
WHERE certificate.certificate_id = verified_mapping.certificate_id;
