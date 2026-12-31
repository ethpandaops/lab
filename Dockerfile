FROM gcr.io/distroless/static-debian12:nonroot

WORKDIR /app

ARG TARGETARCH
COPY --chmod=0755 backend/bin/lab-backend-${TARGETARCH} /app/lab-backend
COPY dist /app/web/frontend

EXPOSE 8080

ENTRYPOINT ["/app/lab-backend"]
