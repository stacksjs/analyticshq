-- PostgreSQL, written by hand like 0000000053, which made the two subscriber
-- tables this builds on.
--
-- On stacks 0.75.755 the framework's SubscriberEmailAction signs every
-- address up through @stacksjs/newsletter, which puts it on a list (the
-- `default` list unless the form names a public one). That writes
-- `email_lists` and `email_list_subscribers` as well as `subscribers`, and
-- the framework withholds the POST /api/email/subscribe route from any app
-- missing them. This app had only `subscribers` and `subscriber_emails`, so
-- the newsletter form in the marketing layout answered 404 once 0.75.755
-- went live.
--
-- Shapes follow storage/framework/defaults/app/Models/{EmailList,
-- EmailListSubscriber}.ts. `is_public` and `double_opt_in` are boolean,
-- which is what the newsletter package writes (PostgreSQL refuses a true or
-- false for an integer column). No comment here carries a semicolon, because
-- the migration runner splits statements on them.

CREATE TABLE IF NOT EXISTS "email_lists" (
  "id" BIGSERIAL PRIMARY KEY,
  "name" varchar(100) NOT NULL,
  "slug" varchar(120),
  "description" varchar(500),
  "subscriber_count" integer DEFAULT 0,
  "active_count" integer DEFAULT 0,
  "unsubscribed_count" integer DEFAULT 0,
  "bounced_count" integer DEFAULT 0,
  "status" varchar(32) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'inactive', 'archived')),
  "is_public" boolean DEFAULT true,
  "double_opt_in" boolean DEFAULT true,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp,
  "uuid" varchar(255)
);
CREATE UNIQUE INDEX IF NOT EXISTS "email_lists_slug_unique" ON "email_lists" ("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "email_lists_uuid_unique" ON "email_lists" ("uuid");

CREATE TABLE IF NOT EXISTS "email_list_subscribers" (
  "id" BIGSERIAL PRIMARY KEY,
  "email_list_id" bigint NOT NULL REFERENCES "email_lists"("id"),
  "subscriber_id" bigint NOT NULL REFERENCES "subscribers"("id"),
  "status" varchar(32) NOT NULL DEFAULT 'subscribed' CHECK ("status" IN ('subscribed', 'unsubscribed', 'pending', 'bounced')),
  "source" varchar(100) DEFAULT 'api',
  "subscribed_at" timestamp,
  "unsubscribed_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp,
  "uuid" varchar(255)
);
CREATE UNIQUE INDEX IF NOT EXISTS "email_list_subscribers_uuid_unique" ON "email_list_subscribers" ("uuid");

-- The list subscribe() would create on the first signup, made here so the
-- people who signed up before it existed can be put on it. Single opt-in,
-- as subscribe() makes it when config/email.ts does not turn double opt-in on.
INSERT INTO "email_lists" ("name", "slug", "double_opt_in", "uuid")
VALUES ('Default', 'default', false, gen_random_uuid()::text)
ON CONFLICT ("slug") DO NOTHING;

-- Everyone already in `subscribers` joins it in the state they are in, so a
-- campaign reaches who it reached before and nobody who had unsubscribed.
-- Each membership gets its own unsubscribe token, and the old link in earlier
-- emails carries the subscriber's uuid, which the framework still honours.
INSERT INTO "email_list_subscribers" (
  "email_list_id", "subscriber_id", "status", "source", "subscribed_at", "unsubscribed_at", "uuid"
)
SELECT
  list."id",
  subscriber."id",
  subscriber."status",
  subscriber."source",
  CASE WHEN subscriber."status" = 'subscribed' THEN subscriber."created_at" END,
  subscriber."unsubscribed_at",
  gen_random_uuid()::text
FROM "subscribers" AS subscriber
JOIN "email_lists" AS list ON list."slug" = 'default'
WHERE subscriber."email" IS NOT NULL AND trim(subscriber."email") <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM "email_list_subscribers" AS membership
    WHERE membership."email_list_id" = list."id"
      AND membership."subscriber_id" = subscriber."id"
  );
