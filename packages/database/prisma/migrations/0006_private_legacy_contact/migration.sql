-- Keep existing values untouched. New reports omit this field.
ALTER TABLE "Complaint" ALTER COLUMN "citizenMobile" DROP NOT NULL;
