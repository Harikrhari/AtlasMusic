output "bedrock_role_arn" { value = aws_iam_role.bedrock.arn }
output "backup_bucket" { value = aws_s3_bucket.backup.bucket }
