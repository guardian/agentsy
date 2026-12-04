FROM eclipse-temurin:21-jre
WORKDIR /opt/myservice
COPY target/universal/stage/ /opt/myservice/
EXPOSE 9000
ENTRYPOINT ["/opt/myservice/bin/myservice", "-Dconfig.file=/etc/gu/s3-sync/application.conf"]
