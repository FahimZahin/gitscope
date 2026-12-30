package com.fahimzahin.gitscope;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableScheduling
@SpringBootApplication
public class GitScopeApplication {

	public static void main(String[] args) {
		SpringApplication.run(GitScopeApplication.class, args);
	}

}
