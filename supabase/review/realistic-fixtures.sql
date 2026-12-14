-- Fictional display data for the original shared mock only. Preserve Auth, documents, grades and decisions.
BEGIN;
SET LOCAL lock_timeout='4s';
UPDATE public.users u SET first_name=n.first,last_name=n.last
FROM (VALUES
 ('coordinator@example.test','Alex Demo','Alex','Rivera'),
 ('faculty@example.test','Robin Demo','Robin','Santiago'),
 ('faculty2@example.test','Casey Sample','Casey','Bautista'),
 ('supervisor@example.test','Morgan Demo','Morgan','Cruz'),
 ('supervisor2@example.test','Jordan Sample','Jordan','Villanueva'),
 ('student@example.test','Mira Demo','Mira','Santos'),
 ('student2@example.test','Theo Sample','Theo','Reyes'),
 ('student3@example.test','Luna Example','Luna','Mendoza'),
 ('student4@example.test','Nico Demo','Nico','Navarro'),
 ('student5@example.test','Ari Sample','Ari','Garcia'),
 ('student6@example.test','Inactive Example','Elise','Ramos'),
 ('company@example.test','Company Administrator 1','Bianca','Flores'),
 ('company2@example.test','Company Administrator 2','Rafael','Lim'),
 ('lab-adviser1@example.test','Ada Fixture','Ada','Pascual'),
 ('lab-adviser2@example.test','Lino Fixture','Lino','Dizon'),
 ('lab-student1@example.test','Maya Sample','Maya','Tan'),
 ('lab-student2@example.test','Jules Sample','Jules','Aquino'),
 ('lab-student3@example.test','Sam Sample','Sam','Castillo'),
 ('lab-student4@example.test','Kai Sample','Kai','Mercado'),
 ('lab-student5@example.test','Remy Sample','Remy','Velasco'),
 ('lab-manager2@example.test','Sample Manager 2','Lia','Soriano'),
 ('lab-manager3@example.test','Sample Manager 3','Paolo','Chua'),
 ('lab-manager4@example.test','Sample Manager 4','Dina','Pineda'),
 ('lab-manager5@example.test','Sample Manager 5','Martin','Rosales')
) n(email,original,first,last)
WHERE u.email=n.email AND concat_ws(' ',u.first_name,u.last_name)=n.original;
UPDATE public.companies c SET company_name=n.company,address=n.location
FROM (VALUES
 ('partner-demo@example.test','Sample Industry Partner','Hiraya Digital Solutions','Ortigas Center, Pasig'),
 ('lab1@example.test','Lantern Demo Labs','Lantern Systems','Eastwood City, Quezon City'),
 ('lab2@example.test','Cobalt Demo Labs','Cobalt Business Services','Bonifacio Global City, Taguig'),
 ('lab3@example.test','Orbit Demo Labs','Orbit Dataworks','Legazpi Village, Makati'),
 ('lab4@example.test','Ripple Demo Labs','Ripple Creative Studio','Ermita, Manila'),
 ('lab5@example.test','Vista Demo Labs','Vista Process Solutions','Alabang, Muntinlupa')
) n(email,original,company,location)
WHERE c.contact_email=n.email AND c.company_name=n.original AND (address='Synthetic Manila address' OR address LIKE 'Sample Campus, Building %');
UPDATE public.internship_opportunities o SET title=n.title||' Intern',location=c.address,
 opp_description=n.task||'. Work alongside the '||n.team||' team at '||c.company_name||'.',
 qualifications='BSIT student with coursework in '||n.area||'.',
 skills=n.skills,responsibilities=n.task||'. Present weekly progress to your assigned supervisor.'
FROM public.companies c,(VALUES
 ('Interface Design','Prototype accessible enrollment forms and check layouts with the design team','design','human-computer interaction','Figma, prototyping, accessibility'),
 ('Data Quality','Reconcile enrollment exports and document missing or duplicate records','analytics','data management','SQL, spreadsheets, data validation'),
 ('Service Desk','Triage support tickets and maintain the onboarding knowledge base','support','computer systems','Ticket management, desktop support'),
 ('Cloud Operations','Review service health dashboards and document incident follow-ups','infrastructure','networking','Linux, monitoring, documentation'),
 ('Web Development','Build reusable components for a student services portal','engineering','web programming','TypeScript, React, CSS'),
 ('Technical Writing','Write onboarding guides and revise product documentation','product','technical communication','Markdown, editing, information design'),
 ('Mobile Testing','Check mobile layouts and reproduce reported accessibility issues','quality assurance','software testing','Test planning, bug reporting'),
 ('Product Support','Organize customer feedback and maintain troubleshooting guides','customer experience','information systems','Customer communication, issue tracking'),
 ('Data Visualization','Design monthly operations dashboards and check source totals','reporting','statistics','Power BI, SQL, spreadsheets'),
 ('Systems Analysis','Map approval workflows and document user requirements','business systems','systems analysis','Process mapping, requirements analysis')
) n(title,task,team,area,skills)
WHERE o.company_id=c.company_id AND c.contact_email IN ('partner-demo@example.test','lab1@example.test')
 AND o.title=n.title||' Intern (Demo)' AND o.location='Demo Campus' AND o.opp_description LIKE 'Practice % in a supervised sandbox.';
DO $$
DECLARE r record; action text; uid int; v text;
BEGIN
FOR r IN SELECT o.*,u.user_id AS owner_id FROM public.internship_opportunities o JOIN public.companies c USING(company_id)
 JOIN public.company_staff s USING(company_id) JOIN public.users u ON s.user_id=u.user_id
 WHERE s.user_role='company' AND u.email IN ('company@example.test','company2@example.test')
 AND o.title=ANY(ARRAY['Interface Design Intern','Data Quality Intern','Service Desk Intern','Cloud Operations Intern','Web Development Intern','Technical Writing Intern','Mobile Testing Intern','Product Support Intern','Data Visualization Intern','Systems Analysis Intern'])
 AND o.opp_status='pending_company' AND o.title<>'Mobile Testing Intern' AND o.opp_description LIKE '%Work alongside the %'
LOOP
 FOREACH action IN ARRAY ARRAY['company','school','activate'] LOOP
 SELECT updated_at::text INTO v FROM public.internship_opportunities WHERE opportunity_id=r.opportunity_id;
 uid:=CASE WHEN action='school' THEN (SELECT user_id FROM public.users WHERE email='coordinator@example.test') ELSE r.owner_id END;
 PERFORM public.il_partner_write(uid,gen_random_uuid(),jsonb_build_object('type',CASE WHEN action='activate' THEN 'posting.activate' WHEN action='school' AND r.title='Data Visualization Intern' THEN 'posting.reject' ELSE 'posting.approve' END,'postingId',r.opportunity_id,'companyId',r.company_id,'version',v,'remarks','Please clarify learning outcomes.'));
 EXIT WHEN r.title='Product Support Intern' OR (action='school' AND r.title='Data Visualization Intern');
 END LOOP;
END LOOP;
IF (SELECT count(*) FROM public.internship_opportunities WHERE opp_status='active')<>7 OR (SELECT count(*) FROM public.internship_opportunities WHERE opp_status='pending_coordinator')<>1 OR (SELECT count(*) FROM public.internship_opportunities WHERE opp_status='rejected')<>1 THEN RAISE EXCEPTION 'Review stage mismatch'; END IF;
END $$;
COMMIT;
