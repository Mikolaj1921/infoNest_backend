CREATE UNIQUE INDEX "WorkspaceInvitation_one_pending_per_workspace_email"
ON "WorkspaceInvitation" ("workspaceId", "email")
WHERE "status" = 'PENDING';