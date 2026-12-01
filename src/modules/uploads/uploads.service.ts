import { Injectable } from '@nestjs/common';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';


@Injectable()
export class UploadsService {
    private s3: S3Client;
    private bucket: string;

    constructor(config: ConfigService) {
        this.s3 = new S3Client({ region: config.getOrThrow('AWS_REGION') });
        this.bucket = config.getOrThrow('S3_BUCKET');
    }

    async presign(filename: string, contentType: string) {
        const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
        const key = `products/${randomUUID()}-${safeName}`;
        const uploadUrl = await getSignedUrl(
            this.s3,
            new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }),
            { expiresIn: 300 },
        );
        return { uploadUrl, key };
    }
}
