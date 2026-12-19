package com.authapp.api;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ApiJavaApplication {

	// Relative to apps/api-java, where Gradle runs the app.
	private static final Path HTTPS_KEY = Path.of("../../certs/localhost-key.pem");
	private static final Path HTTPS_CERT = Path.of("../../certs/localhost.pem");

	public static void main(String[] args) {
		SpringApplication app = new SpringApplication(ApiJavaApplication.class);
		// Local HTTPS if the mkcert certificates exist, the same rule as api-node,
		// so the front end can use either API at the same address.
		if (Files.exists(HTTPS_KEY) && Files.exists(HTTPS_CERT)) {
			app.setDefaultProperties(Map.of(
					"server.ssl.certificate-private-key", "file:" + HTTPS_KEY,
					"server.ssl.certificate", "file:" + HTTPS_CERT));
		}
		app.run(args);
	}
}
