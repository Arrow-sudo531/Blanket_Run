package com.warmmesh.unit;

import com.warmmesh.service.aws.S3Documents;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Signing happens offline, so this needs no AWS account. */
class S3DocumentsTest {

    private final S3Documents documents = new S3Documents("bucket", () -> S3Presigner.builder()
            .region(Region.AP_SOUTH_1)
            .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("id", "secret")))
            .build());

    @Test
    void uploadsAreLimitedToTheAnnouncedTypeAndSize() {
        String url = documents.uploadUrl("pending/u/DOC-1", "image/png", 5);
        assertTrue(url.startsWith("https://bucket.s3.ap-south-1.amazonaws.com/pending/u/DOC-1?"), url);
        // Exactly the headers a browser sends by itself; one more and every upload would be refused.
        assertTrue(url.contains("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost&")
                || url.endsWith("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost"), url);
        assertFalse(url.toLowerCase().contains("checksum"), url);
        assertTrue(url.contains("X-Amz-Expires=600"), url);
    }

    @Test
    void filesAreShownWithTheirCheckedType() {
        String url = documents.viewUrl("documents/u/DOC-1", "application/pdf");
        assertTrue(url.contains("response-content-type=application%2Fpdf"), url);
        assertTrue(url.contains("X-Amz-Expires=600"), url);
    }
}
