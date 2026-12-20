# Ondine on AWS: Claude on Amazon Bedrock for AI mix, plus an S3 backup of audio masters.
# The Azure API identity reaches AWS through OIDC web identity federation: no AWS keys are stored.
terraform {
  required_version = ">= 1.7"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.80" }
  }
}
provider "aws" { region = var.region }

locals {
  name = "ondine-${var.env}"
  tags = { app = "ondine", env = var.env }
  # Entra ID issues the managed identity token; this is the issuer AWS trusts.
  issuer_host = "sts.windows.net/${var.azure_tenant_id}/"
}

resource "aws_iam_openid_connect_provider" "entra" {
  url            = "https://${local.issuer_host}"
  client_id_list = [var.token_audience]
  tags           = local.tags
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.entra.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.issuer_host}:aud"
      values   = [var.token_audience]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.issuer_host}:sub"
      values   = [var.azure_api_principal_id] # object id of the API's managed identity
    }
  }
}
resource "aws_iam_role" "bedrock" {
  name                 = "${local.name}-bedrock-invoke"
  assume_role_policy   = data.aws_iam_policy_document.trust.json
  max_session_duration = 3600
  tags                 = local.tags
}

data "aws_iam_policy_document" "bedrock" {
  statement {
    sid = "InvokeClaude"
    # Confirm the exact actions and resource ARNs for the Bedrock endpoint and model you enable.
    actions   = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"]
    resources = var.bedrock_model_arns
  }
  statement {
    sid       = "WriteAudioBackup"
    actions   = ["s3:PutObject", "s3:AbortMultipartUpload", "s3:ListBucket"]
    resources = [aws_s3_bucket.backup.arn, "${aws_s3_bucket.backup.arn}/*"]
  }
}
resource "aws_iam_role_policy" "bedrock" {
  role   = aws_iam_role.bedrock.id
  policy = data.aws_iam_policy_document.bedrock.json
}

# ---------- S3: off-cloud backup of audio masters ----------
resource "aws_s3_bucket" "backup" {
  bucket = "${local.name}-masters-backup-${var.suffix}"
  tags   = local.tags
}
resource "aws_s3_bucket_public_access_block" "backup" {
  bucket                  = aws_s3_bucket.backup.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "backup" {
  bucket = aws_s3_bucket.backup.id
  versioning_configuration { status = "Enabled" }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "backup" {
  bucket = aws_s3_bucket.backup.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "aws:kms" }
  }
}
resource "aws_s3_bucket_lifecycle_configuration" "backup" {
  bucket = aws_s3_bucket.backup.id
  rule {
    id     = "to-glacier"
    status = "Enabled"
    filter {}
    transition {
      days          = 30
      storage_class = "GLACIER_IR"
    }
    noncurrent_version_expiration { noncurrent_days = 90 }
  }
}

# ---------- guardrail: Bedrock invocation logging ----------
resource "aws_cloudwatch_log_group" "bedrock" {
  name              = "/ondine/${var.env}/bedrock"
  retention_in_days = 30
  tags              = local.tags
}
