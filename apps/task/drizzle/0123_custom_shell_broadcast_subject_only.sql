-- A broadcast has a subject and no name of its own (Tyler, 13 Dec 2026: "there
-- is no such thing as broadcast name. only subject"). Before then, New
-- newsletter saved only a name and left the subject empty, so a draft made
-- that way takes its name as its subject here, once, and nothing typed is
-- lost. A broadcast with a subject keeps it. A sent one always has one: the
-- send refuses an empty subject.
UPDATE "broadcasts" SET "subject" = "name" WHERE btrim("subject") = '';

-- The app no longer reads or writes "name". The column stays so no stored
-- text is dropped; it takes an empty default so new rows need nothing in it.
ALTER TABLE "broadcasts" ALTER COLUMN "name" SET DEFAULT '';
