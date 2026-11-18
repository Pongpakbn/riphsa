CREATE TABLE "articles" (
	"lang" text NOT NULL,
	"id" text NOT NULL,
	"date" text NOT NULL,
	"level" text DEFAULT 'easy' NOT NULL,
	"title" text NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"type" text NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"paragraphs" jsonb NOT NULL,
	"turns" jsonb,
	"key_vocab" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "articles_lang_id_pk" PRIMARY KEY("lang","id")
);
--> statement-breakpoint
CREATE TABLE "review_log" (
	"lang" text NOT NULL,
	"date" text NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"new_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_log_lang_date_pk" PRIMARY KEY("lang","date")
);
--> statement-breakpoint
CREATE TABLE "sentences" (
	"lang" text NOT NULL,
	"id" text NOT NULL,
	"sentence" text NOT NULL,
	"reading" text,
	"thai" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"to_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"level" integer,
	"srs_interval_days" real,
	"srs_ease" real,
	"srs_due_at" timestamp with time zone,
	"srs_lapses" integer,
	"srs_last_reviewed_at" timestamp with time zone,
	CONSTRAINT "sentences_lang_id_pk" PRIMARY KEY("lang","id")
);
--> statement-breakpoint
CREATE TABLE "vocab" (
	"lang" text NOT NULL,
	"id" text NOT NULL,
	"word" text NOT NULL,
	"word_norm" text,
	"reading" text,
	"pos" text NOT NULL,
	"thai" text NOT NULL,
	"example" text NOT NULL,
	"example_thai" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"to_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"level" integer,
	"srs_interval_days" real,
	"srs_ease" real,
	"srs_due_at" timestamp with time zone,
	"srs_lapses" integer,
	"srs_last_reviewed_at" timestamp with time zone,
	CONSTRAINT "vocab_lang_id_pk" PRIMARY KEY("lang","id")
);
--> statement-breakpoint
CREATE INDEX "articles_lang_date_index" ON "articles" USING btree ("lang","date");--> statement-breakpoint
CREATE INDEX "sentences_lang_index" ON "sentences" USING btree ("lang");--> statement-breakpoint
CREATE INDEX "sentences_due_idx" ON "sentences" USING btree ("lang","srs_due_at");--> statement-breakpoint
CREATE INDEX "vocab_lang_index" ON "vocab" USING btree ("lang");--> statement-breakpoint
CREATE INDEX "vocab_norm_idx" ON "vocab" USING btree ("lang","word_norm");--> statement-breakpoint
CREATE INDEX "vocab_due_idx" ON "vocab" USING btree ("lang","srs_due_at");