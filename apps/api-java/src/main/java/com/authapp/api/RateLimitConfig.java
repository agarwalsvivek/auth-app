package com.authapp.api;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
class RateLimitConfig implements WebMvcConfigurer {

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry
			.addInterceptor(
					new RateLimiter(10, Duration.ofMinutes(15), true, "Too many failed logins. Try again later."))
			.addPathPatterns("/api/login");
		registry
			.addInterceptor(
					new RateLimiter(10, Duration.ofHours(1), false, "Too many sign-up attempts. Try again later."))
			.addPathPatterns("/api/register");
	}

}