package com.authapp.api;

import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import tools.jackson.databind.JsonNode;

// Swagger UI is at /api/docs.
@Configuration
@OpenAPIDefinition(info = @Info(title = "Auth API", version = "1.0.0"))
@SecurityScheme(name = "bearer", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
class OpenApiConfig {

	// The endpoints read their body as a JsonNode, which says nothing about its fields.
	record Credentials(String username, String password) {
	}

	static {
		SpringDocUtils.getConfig().replaceWithClass(JsonNode.class, Credentials.class);
	}

}
