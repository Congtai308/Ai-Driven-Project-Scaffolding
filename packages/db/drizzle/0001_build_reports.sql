CREATE TABLE "build_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"run_id" uuid,
	"wall_ms" integer NOT NULL,
	"active_ms" integer NOT NULL,
	"tokens_total" integer NOT NULL,
	"tasks_done" integer NOT NULL,
	"tasks_total" integer NOT NULL,
	"acceptance_passed" integer,
	"acceptance_total" integer,
	"interventions" integer NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "build_reports" ADD CONSTRAINT "build_reports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "build_reports" ADD CONSTRAINT "build_reports_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "build_reports_project" ON "build_reports" USING btree ("project_id");