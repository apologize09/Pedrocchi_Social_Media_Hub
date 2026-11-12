# Data Model Evolution

## Conventions
UUID/ULID IDs; UTC timestamps in backend; workspace timezone in UI; null means unknown, zero means measured zero; tenant-owned V2 records carry workspaceId; brand-scoped records carry brandId.

## V1.5 entities
Workspace(id,name,timezone,weekStartsOn); Brand(id,workspaceId,name,status); Post(id,workspaceId,brandId,platform,title,caption,contentType,creatorId,campaignId,tags,scheduledAt,publishedAt,status,targetMetricKey,targetValue,platformPostUrl,notes,createdAt,updatedAt,deletedAt); MetricSnapshot(id,postId,platform,metricKey,value nullable,unit,periodStart,periodEnd,capturedAt,source,sourceRef,completeness); Creator; Campaign; Asset; ImportJob; BackupManifest; Report.

## V2 entities
User; WorkspaceMembership; Role; Permission; RolePermission; optional BrandMembership; Invitation; AuditLog; StoredAsset; ReportArtifact.
Suggested indexes: posts(workspace_id,brand_id,scheduled_at), posts(brand_id,platform,status), metric_snapshots(post_id,metric_key,captured_at), memberships(workspace_id,user_id), audit_logs(workspace_id,created_at).

## V3 entities
SocialConnection(id,workspaceId,brandId,platform,externalAccountId,accountName,scopes,status,connectedBy,connectedAt,lastValidatedAt); OAuthCredential(encryptedAccessToken,encryptedRefreshToken,expiresAt,keyVersion); ProviderCapability; SyncJob; SyncRun; ExternalPostMapping; PlatformMetricDefinition; WebhookEvent.
MetricSnapshot gains connectionId, providerMetricKey, fetchedAt, sourcePeriod and rawPayloadHash.

## Metric semantics
Every metric definition records canonical key, provider key, definition, unit, aggregation rule, time basis and availability constraints. Do not aggregate incompatible platform metrics into an unlabeled total.
