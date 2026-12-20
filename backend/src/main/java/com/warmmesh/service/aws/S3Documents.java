package com.warmmesh.service.aws;

import com.warmmesh.service.DocumentStore;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.time.Duration;
import java.util.function.Supplier;

/** Files in a private S3 bucket. The clients are created on first use, to keep cold starts short. */
public final class S3Documents implements DocumentStore {

    private static final Duration VALID_FOR = Duration.ofMinutes(10);

    private final String bucket;
    private final Supplier<S3Presigner> createPresigner;
    private S3Presigner presigner;
    private S3Client client;

    public S3Documents(String bucket) {
        this(bucket, S3Presigner::create);
    }

    public S3Documents(String bucket, Supplier<S3Presigner> createPresigner) {
        this.bucket = bucket;
        this.createPresigner = createPresigner;
    }

    /** Type and length are part of the signature, so S3 refuses any other file. */
    @Override
    public String uploadUrl(String key, String contentType, long size) {
        return presigner().presignPutObject(p -> p.signatureDuration(VALID_FOR)
                .putObjectRequest(o -> o.bucket(bucket).key(key).contentType(contentType).contentLength(size)))
                .url().toString();
    }

    @Override
    public String viewUrl(String key, String contentType) {
        return presigner().presignGetObject(p -> p.signatureDuration(VALID_FOR)
                .getObjectRequest(o -> o.bucket(bucket).key(key).responseContentType(contentType)
                        .responseContentDisposition("inline")))
                .url().toString();
    }

    @Override
    public StoredFile describe(String key) {
        try {
            var head = client().headObject(r -> r.bucket(bucket).key(key));
            return new StoredFile(head.contentType(), head.contentLength());
        } catch (NoSuchKeyException e) {
            return null;
        }
    }

    @Override
    public void copy(String fromKey, String toKey) {
        client().copyObject(r -> r.sourceBucket(bucket).sourceKey(fromKey)
                .destinationBucket(bucket).destinationKey(toKey));
    }

    private synchronized S3Presigner presigner() {
        if (presigner == null) {
            presigner = createPresigner.get();
        }
        return presigner;
    }

    private synchronized S3Client client() {
        if (client == null) {
            client = S3Client.builder().httpClientBuilder(UrlConnectionHttpClient.builder()).build();
        }
        return client;
    }
}
