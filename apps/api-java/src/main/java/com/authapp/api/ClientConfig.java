package com.authapp.api;

import java.io.IOException;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

// Serves the front end's production build, so there is a UI even when the Vite
// dev server isn't running.
@Configuration
class ClientConfig implements WebMvcConfigurer {

	// Relative to apps/api-java, where Gradle runs the app.
	private static final String CLIENT_DIST = "file:../tanstack-router/dist/";

	@Override
	public void addViewControllers(ViewControllerRegistry registry) {
		registry.addViewController("/").setViewName("forward:/index.html");
	}

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		registry.addResourceHandler("/**")
			.addResourceLocations(CLIENT_DIST)
			.resourceChain(false)
			.addResolver(new SpaResolver());
	}

	// Any path that isn't a file gets index.html, so client-side routes like
	// /login work on reload or direct visit. Unknown API routes still get a 404.
	private static class SpaResolver extends PathResourceResolver {

		@Override
		protected Resource getResource(String path, Resource location) throws IOException {
			Resource file = super.getResource(path, location);
			if (file != null || path.equals("api") || path.startsWith("api/")) {
				return file;
			}
			return super.getResource("index.html", location);
		}

	}

}
